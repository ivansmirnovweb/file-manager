import { randomUUID } from "node:crypto";
import {
  fileNameSchema,
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  MAX_ARCHIVE_BYTES,
  type CreateFileInput,
  type UpdateFileContentInput,
} from "#shared/schemas/files";
import type {
  DirectoryListing,
  FileContent,
  FileEntry,
} from "#shared/types/files";
import { findDriveById } from "../drives/drives.repository";
import { withDriveLock } from "../drives/drives.queue";
import {
  FileOperationError,
  unavailable,
  versionConflict,
} from "./files.errors";
import {
  commitFileChange,
  findFiles,
  isBlobReferenced,
  recordFileAudit,
  type FileRecord,
  type NewFileRecord,
  type FileChange,
  type FilesSnapshot,
} from "./files.repository";
import {
  publishBlob,
  publishBlobs,
  readBlob,
  removeBlob,
} from "./files.storage";
import { assertTextSize, validateText } from "./helpers/validateText";
import {
  createArchive,
  extractArchive,
  type ArchiveEntry,
} from "./helpers/archive";

// Основные операции с файлами и папками

export const createFile = (
  ownerId: string,
  driveId: string,
  input: CreateFileInput,
) =>
  withDriveLock(driveId, async () => {
    const { kind, name, parentId, content } = input;
    const driveFiles = await loadDriveFiles(ownerId, driveId);
    checkDestination(driveFiles.index, parentId, name);

    const bytes =
      kind === "directory" ? undefined : Buffer.from(content, "utf8");
    if (bytes !== undefined) validateText(name, bytes);

    await saveNewEntry(driveFiles, { parentId, name }, bytes, "file.create");
  });

export const uploadFile = (
  ownerId: string,
  driveId: string,
  parentId: string | undefined,
  name: string,
  bytes: Buffer,
) =>
  withDriveLock(driveId, async () => {
    const driveFiles = await loadDriveFiles(ownerId, driveId);
    checkDestination(driveFiles.index, parentId, name);
    if (bytes.length > MAX_FILE_BYTES) {
      throw new FileOperationError("limit_exceeded", "Файл превышает 10 МиБ");
    }

    await saveNewEntry(driveFiles, { parentId, name }, bytes, "file.upload");
  });

export const readFileContent = (
  ownerId: string,
  driveId: string,
  fileId: string,
): Promise<FileContent> =>
  withDriveLock(driveId, async () => {
    const { drive, file } = await loadFileEntry(ownerId, driveId, fileId);
    assertTextSize(file.size);

    const bytes = await contentOf(ownerId, driveId, file);
    const content = validateText(file.name, bytes);

    await recordFileAudit(
      buildFileAuditEvent(ownerId, drive, "file.read", file),
    );

    return { content, version: file.version };
  });

export const updateFileContent = (
  ownerId: string,
  driveId: string,
  fileId: string,
  input: UpdateFileContentInput,
): Promise<FileContent> =>
  withDriveLock(driveId, async () => {
    const { drive, records, index } = await loadDriveFiles(ownerId, driveId);
    const file = entryById(index, fileId);
    const { expectedVersion } = input;
    const oldBlobId = requireEditableBlobId(file, expectedVersion);

    const bytes = Buffer.from(input.content, "utf8");
    const content = validateText(file.name, bytes);
    checkQuota(records, drive.capacity, bytes.length - file.size);

    const blobId = await publishBlob(ownerId, driveId, bytes, drive.capacity);
    // При ошибке коммита сохраняем оба файла для восстановления.
    await persistFileChange({
      ownerId,
      driveId,
      replaceContent: { fileId, expectedVersion, blobId, size: bytes.length },
      audit: buildFileAuditEvent(ownerId, drive, "file.update", file),
    });
    await removeUnreferencedBlobs(ownerId, driveId, [oldBlobId]);

    return { content, version: expectedVersion + 1 };
  });

export const downloadFile = (
  ownerId: string,
  driveId: string,
  fileId: string,
) =>
  withDriveLock(driveId, async () => {
    const { drive, file } = await loadFileEntry(ownerId, driveId, fileId);
    const bytes = await contentOf(ownerId, driveId, file);

    await recordFileAudit(
      buildFileAuditEvent(ownerId, drive, "file.download", file),
    );

    return { name: file.name, bytes };
  });

export const deleteFile = (ownerId: string, driveId: string, fileId: string) =>
  withDriveLock(driveId, async () => {
    const { drive, index, file } = await loadFileEntry(
      ownerId,
      driveId,
      fileId,
    );
    const entriesToDelete = descendants(index, file);
    const idsToDelete = entriesToDelete.map((entry) => entry.id);
    const candidateBlobIds = entriesToDelete.map((entry) => entry.blobId);

    await persistFileChange({
      ownerId,
      driveId,
      remove: idsToDelete,
      audit: buildFileAuditEvent(ownerId, drive, "file.delete", file),
    });

    // Удаляем содержимое только после подтверждения транзакции.
    await removeUnreferencedBlobs(ownerId, driveId, candidateBlobIds);
  });

export const listDirectory = (
  ownerId: string,
  driveId: string,
  parentId?: string,
): Promise<DirectoryListing> =>
  withDriveLock(driveId, async () => {
    const { index } = await loadDriveFiles(ownerId, driveId);
    const children = index.childrenByParent.get(parentId ?? null) ?? [];
    const entries = children.map(toEntry);
    const path = ancestors(index, parentId).map(({ id, name }) => ({
      id,
      name,
    }));

    return { entries, ancestors: path };
  });

// ZIP-архивы

export const archiveFile = (
  ownerId: string,
  driveId: string,
  fileId: string,
  name: string,
) =>
  withDriveLock(driveId, async () => {
    const driveFiles = await loadDriveFiles(ownerId, driveId);
    const { index } = driveFiles;
    const source = entryById(index, fileId);
    checkDestination(index, source.parentId, name);

    const selected = descendants(index, source);
    const totalBytes = selected.reduce((sum, entry) => sum + entry.size, 0);
    if (totalBytes > MAX_ARCHIVE_BYTES) {
      throw new FileOperationError(
        "limit_exceeded",
        "Слишком много данных для ZIP",
      );
    }
    if (selected.length > MAX_ENTRIES) {
      throw new FileOperationError(
        "limit_exceeded",
        "В ZIP допускается до 1000 элементов",
      );
    }

    const entries: ArchiveEntry[] = [];
    for (const item of selected) {
      const path = archiveEntryPath(index, source, item);
      const directory = item.kind === "directory";
      const content = directory
        ? new Uint8Array()
        : await contentOf(ownerId, driveId, item);
      entries.push({ path, directory, content });
    }

    const bytes = await createArchive(entries);
    await saveNewEntry(
      driveFiles,
      { parentId: source.parentId, name },
      bytes,
      "file.archive",
    );
  });

export const extractFile = (
  ownerId: string,
  driveId: string,
  fileId: string,
  name: string,
) =>
  withDriveLock(driveId, async () => {
    const { drive, records, index } = await loadDriveFiles(ownerId, driveId);
    const file = entryById(index, fileId);
    checkDestination(index, file.parentId, name);

    const bytes = await contentOf(ownerId, driveId, file);
    const entries = await extractArchive(bytes);
    const totalBytes = entries.reduce(
      (sum, entry) => sum + entry.content.length,
      0,
    );
    checkQuota(records, drive.capacity, totalBytes);

    const rootFolder: NewFileRecord = {
      id: randomUUID(),
      driveId,
      parentId: file.parentId,
      name,
      kind: "directory",
    };
    const rootFolderDepth = ancestors(index, file.parentId).length + 1;
    const { filesWithContent, recordsToInsert } = prepareExtractedTree(
      entries,
      rootFolder,
      rootFolderDepth,
    );

    const blobIds = await publishBlobs(
      ownerId,
      driveId,
      filesWithContent.map(({ content }) => content),
      drive.capacity,
    );
    for (const [position, { record }] of filesWithContent.entries()) {
      const blobId = blobIds[position];
      if (!blobId) throw new Error("Missing published ZIP content");
      record.blobId = blobId;
    }

    await persistFileChange({
      ownerId,
      driveId,
      insert: recordsToInsert,
      audit: buildFileAuditEvent(ownerId, drive, "file.extract", rootFolder),
    });
  });

// Путь в ZIP начинается с выбранного файла или папки.
const archiveEntryPath = (
  index: FileIndex,
  source: FileLocation,
  item: FileLocation,
) => {
  if (item.id === source.id) return item.name;

  const parents = ancestors(index, item.parentId);
  const sourcePosition = parents.findIndex((parent) => parent.id === source.id);
  const relativeParents = parents.slice(sourcePosition).map(({ name }) => name);

  return [...relativeParents, item.name].join("/");
};

// Готовим записи для всех файлов и папок до публикации содержимого.
const prepareExtractedTree = (
  entries: ArchiveEntry[],
  rootFolder: NewFileRecord,
  rootFolderDepth: number,
) => {
  const { driveId, id: rootFolderId } = rootFolder;
  const recordsToInsert = [rootFolder];
  const filesWithContent: { record: NewFileRecord; content: Uint8Array }[] = [];
  const directoryIdsByPath = new Map<string, string>();

  // Создаём и те папки, которые в ZIP указаны только в пути файла.
  const ensureDirectory = (segments: string[]) => {
    let parentId = rootFolderId;
    let path = "";

    for (const name of segments) {
      if (!name) {
        throw new FileOperationError(
          "invalid_content",
          "Некорректный путь ZIP",
        );
      }

      path = path ? `${path}/${name}` : name;
      let directoryId = directoryIdsByPath.get(path);
      if (!directoryId) {
        directoryId = randomUUID();
        directoryIdsByPath.set(path, directoryId);
        recordsToInsert.push({
          id: directoryId,
          driveId,
          parentId,
          name,
          kind: "directory",
        });
      }

      parentId = directoryId;
    }

    return parentId;
  };

  for (const entry of entries) {
    const segments = entry.path.split("/");
    if (rootFolderDepth + segments.length > MAX_DEPTH) {
      throw new FileOperationError(
        "invalid_content",
        "Превышена глубина папок",
      );
    }
    if (entry.directory) {
      ensureDirectory(segments);
      continue;
    }

    const name = segments.pop();
    if (!name) {
      throw new FileOperationError("invalid_content", "Некорректное имя ZIP");
    }

    const parentId = ensureDirectory(segments);
    const record: NewFileRecord = {
      id: randomUUID(),
      driveId,
      parentId,
      name,
      kind: "file",
      size: entry.content.length,
    };
    recordsToInsert.push(record);
    filesWithContent.push({ record, content: entry.content });
  }

  if (recordsToInsert.length > MAX_ENTRIES + 1) {
    throw new FileOperationError(
      "limit_exceeded",
      "Слишком много элементов ZIP, включая неявные папки",
    );
  }

  return { recordsToInsert, filesWithContent };
};

// Доступ к диску и дерево файлов

export const requireOwnedDrive = async (ownerId: string, driveId: string) => {
  const drive = await findDriveById(driveId, ownerId);
  if (!drive) throw unavailable();
  return drive;
};

const loadDriveFiles = async (ownerId: string, driveId: string) => {
  const drive = await requireOwnedDrive(ownerId, driveId);
  const records = await findFiles(driveId);
  const index = indexFiles(records);

  return { drive, records, index };
};

const loadFileEntry = async (
  ownerId: string,
  driveId: string,
  fileId: string,
) => {
  const { drive, index } = await loadDriveFiles(ownerId, driveId);
  const file = entryById(index, fileId);

  return { drive, index, file };
};

type FileLocation = Pick<FileRecord, "id" | "parentId" | "name" | "kind">;

type FileIndex<T extends FileLocation = FileLocation> = {
  byId: Map<string, T>;
  childrenByParent: Map<string | null, T[]>;
};

const indexFiles = <T extends FileLocation>(records: T[]): FileIndex<T> => {
  const byId = new Map<string, T>();
  const childrenByParent = new Map<string | null, T[]>();

  for (const record of records) {
    const siblings = childrenByParent.get(record.parentId) ?? [];

    byId.set(record.id, record);
    siblings.push(record);
    childrenByParent.set(record.parentId, siblings);
  }

  return { byId, childrenByParent };
};

const entryById = <T extends FileLocation>(
  index: FileIndex<T>,
  id: string,
): T => {
  const entry = index.byId.get(id);
  if (!entry) throw unavailable();
  return entry;
};

const ancestors = (
  index: FileIndex,
  parentId?: string | null,
): FileLocation[] => {
  const result: FileLocation[] = [];
  let id = parentId;
  while (id) {
    const entry = entryById(index, id);
    if (entry.kind !== "directory") throw unavailable();
    result.unshift(entry);
    if (result.length > MAX_DEPTH)
      throw new FileOperationError(
        "invalid_content",
        "Превышена глубина папок",
      );
    id = entry.parentId;
  }
  return result;
};

const descendants = (
  index: FileIndex<FileRecord>,
  root: FileRecord,
): FileRecord[] => {
  const result = [root];
  const visitedIds = new Set([root.id]);

  // Добавленные в result потомки становятся следующими элементами обхода.
  for (let cursor = 0; cursor < result.length; cursor++) {
    const parent = result[cursor];
    if (!parent) continue;

    const children = index.childrenByParent.get(parent.id) ?? [];
    for (const child of children) {
      if (visitedIds.has(child.id)) continue;

      visitedIds.add(child.id);
      result.push(child);
    }
  }

  return result;
};

const checkDestination = (
  index: FileIndex,
  parentId: string | undefined | null,
  name: string,
  exceptId?: string,
) => {
  if (!fileNameSchema.safeParse(name).success) {
    throw new FileOperationError("invalid_input", "Недопустимое имя");
  }

  const depth = ancestors(index, parentId).length + 1;
  if (depth > MAX_DEPTH) {
    throw new FileOperationError("invalid_content", "Превышена глубина папок");
  }

  const siblings = index.childrenByParent.get(parentId ?? null) ?? [];
  const nameTaken = siblings.some(
    (record) => record.id !== exceptId && record.name === name,
  );
  if (nameTaken) {
    throw new FileOperationError(
      "name_conflict",
      "Элемент с таким именем уже существует",
    );
  }
};

const toEntry = (record: FileRecord): FileEntry => ({
  id: record.id,
  parentId: record.parentId,
  name: record.name,
  kind: record.kind,
  size: record.size,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});

// Квота, метаданные, аудит и содержимое

const saveNewEntry = async (
  {
    drive,
    records,
  }: Pick<Awaited<ReturnType<typeof loadDriveFiles>>, "drive" | "records">,
  { parentId, name }: Pick<NewFileRecord, "parentId" | "name">,
  bytes: Uint8Array | undefined,
  action: "file.create" | "file.upload" | "file.archive",
) => {
  const { id: driveId, ownerId, capacity } = drive;
  const size = bytes?.length ?? 0;
  checkQuota(records, capacity, size);

  const id = randomUUID();
  // Пустой буфер обозначает файл нулевого размера, undefined — папку.
  const kind = bytes === undefined ? "directory" : "file";
  const blobId =
    bytes === undefined
      ? null
      : await publishBlob(ownerId, driveId, bytes, capacity);

  await persistFileChange({
    ownerId,
    driveId,
    insert: [{ id, driveId, parentId, name, kind, blobId, size }],
    audit: buildFileAuditEvent(ownerId, drive, action, { id, name }),
  });
};

const checkQuota = (
  records: FileRecord[],
  capacity: number,
  incomingBytes: number,
) => {
  const usedBytes = records.reduce((sum, record) => sum + record.size, 0);

  if (usedBytes + incomingBytes > capacity) {
    throw new FileOperationError(
      "quota_exceeded",
      "Недостаточно свободного места на диске",
    );
  }
};

const persistFileChange = (
  change: FileChange & { ownerId: string; driveId: string },
) =>
  commitFileChange(change.ownerId, change.driveId, (snapshot) =>
    prepareFileChange(snapshot, change.ownerId, change.driveId, change),
  );

const prepareFileChange = (
  snapshot: FilesSnapshot,
  ownerId: string,
  driveId: string,
  change: FileChange,
): FileChange => {
  const { drive, records } = snapshot;
  if (!drive || drive.id !== driveId || drive.ownerId !== ownerId) {
    throw unavailable();
  }

  const entriesToInsert = change.insert ?? [];
  const idsToRemove = change.remove ?? [];
  const incomingBytes = entriesToInsert.reduce(
    (sum, file) => sum + (file.size ?? 0),
    0,
  );
  const replacement = change.replaceContent;
  let replacementDelta = 0;
  if (replacement) {
    const current = records.find((file) => file.id === replacement.fileId);
    if (!current) throw unavailable();

    requireEditableBlobId(current, replacement.expectedVersion);
    replacementDelta = replacement.size - current.size;
  }
  checkQuota(records, drive.capacity, incomingBytes + replacementDelta);

  // Новые записи могут ссылаться на папки из того же изменения.
  const newLocations: FileLocation[] = entriesToInsert.map((entry) => ({
    id: entry.id,
    parentId: entry.parentId ?? null,
    name: entry.name,
    kind: entry.kind,
  }));
  const index = indexFiles([...records, ...newLocations]);

  for (const entry of entriesToInsert) {
    if (entry.driveId !== driveId) throw unavailable();
    checkDestination(index, entry.parentId, entry.name, entry.id);
  }
  for (const id of idsToRemove) entryById(index, id);

  return {
    ...change,
    audit: { ...change.audit, userId: ownerId, driveId, driveName: drive.name },
  };
};

const buildFileAuditEvent = (
  ownerId: string,
  drive: Awaited<ReturnType<typeof requireOwnedDrive>>,
  action: string,
  file?: Pick<FileRecord, "id" | "name">,
) => ({
  userId: ownerId,
  driveId: drive.id,
  driveName: drive.name,
  fileId: file?.id,
  fileName: file?.name,
  action,
});

const requireFileBlobId = (file: FileRecord) => {
  if (file.kind !== "file" || !file.blobId) {
    throw new FileOperationError("invalid_input", "Выбери файл");
  }

  return file.blobId;
};

const requireEditableBlobId = (file: FileRecord, expectedVersion: number) => {
  const blobId = requireFileBlobId(file);
  if (file.version !== expectedVersion) throw versionConflict();

  assertTextSize(file.size);
  return blobId;
};

const contentOf = (ownerId: string, driveId: string, file: FileRecord) =>
  readBlob(ownerId, driveId, requireFileBlobId(file), file.size);

const removeUnreferencedBlobs = async (
  ownerId: string,
  driveId: string,
  candidateBlobIds: (string | null)[],
) => {
  for (const blobId of candidateBlobIds) {
    if (!blobId) continue;
    try {
      const referenced = await isBlobReferenced(blobId);
      if (referenced) continue;

      await removeBlob(ownerId, driveId, blobId);
    } catch {
      console.warn("Files blob cleanup failed", { driveId, blobId });
    }
  }
};
