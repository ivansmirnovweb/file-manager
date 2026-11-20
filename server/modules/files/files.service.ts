import { randomUUID } from "node:crypto";
import {
  fileNameSchema,
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
  MAX_ARCHIVE_BYTES,
  type CreateFileInput,
} from "#shared/schemas/files";
import type { DirectoryListing, FileEntry } from "#shared/types/files";
import { findDriveById } from "../drives/drives.repository";
import { withDriveLock } from "../drives/drives.queue";
import { FileOperationError, unavailable } from "./files.errors";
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
import { validateText } from "./helpers/validateText";
import {
  createArchive,
  extractArchive,
  type ArchiveEntry,
} from "./helpers/archive";

export const requireOwnedDrive = async (ownerId: string, driveId: string) => {
  const drive = await findDriveById(driveId, ownerId);
  if (!drive) throw unavailable();
  return drive;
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
    byId.set(record.id, record);
    const siblings = childrenByParent.get(record.parentId) ?? [];
    siblings.push(record);
    childrenByParent.set(record.parentId, siblings);
  }
  return { byId, childrenByParent };
};
const context = async (ownerId: string, driveId: string) => {
  const drive = await requireOwnedDrive(ownerId, driveId);
  const records = await findFiles(driveId);
  return { drive, records, index: indexFiles(records) };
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
const checkDestination = (
  index: FileIndex,
  parentId: string | undefined | null,
  name: string,
  exceptId?: string,
) => {
  if (!fileNameSchema.safeParse(name).success)
    throw new FileOperationError("invalid_input", "Недопустимое имя");
  if (ancestors(index, parentId).length + 1 > MAX_DEPTH)
    throw new FileOperationError("invalid_content", "Превышена глубина папок");
  if (
    index.childrenByParent
      .get(parentId ?? null)
      ?.some((record) => record.id !== exceptId && record.name === name)
  )
    throw new FileOperationError(
      "name_conflict",
      "Элемент с таким именем уже существует",
    );
};
const checkQuota = (records: FileRecord[], capacity: number, extra: number) => {
  if (records.reduce((sum, record) => sum + record.size, 0) + extra > capacity)
    throw new FileOperationError(
      "quota_exceeded",
      "Недостаточно свободного места на диске",
    );
};
const validateFileChange = (
  snapshot: FilesSnapshot,
  ownerId: string,
  driveId: string,
  change: FileChange,
): FileChange => {
  const { drive, records } = snapshot;
  if (!drive || drive.id !== driveId || drive.ownerId !== ownerId)
    throw unavailable();
  const extra = (change.insert ?? []).reduce(
    (sum, file) => sum + (file.size ?? 0),
    0,
  );
  checkQuota(records, drive.capacity, extra);
  const locations: FileLocation[] = [
    ...records,
    ...(change.insert ?? []).map((entry) => ({
      id: entry.id,
      parentId: entry.parentId ?? null,
      name: entry.name,
      kind: entry.kind,
    })),
  ];
  const index = indexFiles(locations);
  for (const entry of change.insert ?? []) {
    if (entry.driveId !== driveId) throw unavailable();
    checkDestination(index, entry.parentId, entry.name, entry.id);
  }
  for (const id of change.remove ?? []) entryById(index, id);
  return {
    ...change,
    audit: { ...change.audit, userId: ownerId, driveId, driveName: drive.name },
  };
};
const persistFileChange = (
  change: FileChange & { ownerId: string; driveId: string },
) =>
  commitFileChange(change.ownerId, change.driveId, (snapshot) =>
    validateFileChange(snapshot, change.ownerId, change.driveId, change),
  );
const toEntry = (record: FileRecord): FileEntry => ({
  id: record.id,
  parentId: record.parentId,
  name: record.name,
  kind: record.kind,
  size: record.size,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString(),
});
const audit = (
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
const contentOf = async (
  ownerId: string,
  driveId: string,
  file: FileRecord,
) => {
  if (file.kind !== "file" || !file.blobId)
    throw new FileOperationError("invalid_input", "Выбери файл");
  return readBlob(ownerId, driveId, file.blobId, file.size);
};
const cleanBlobs = async (
  ownerId: string,
  driveId: string,
  blobs: (string | null)[],
) => {
  for (const blob of blobs) {
    if (!blob) continue;
    try {
      if (!(await isBlobReferenced(blob)))
        await removeBlob(ownerId, driveId, blob);
    } catch {
      console.warn("Deferred removal of an unreferenced Files blob");
    }
  }
};

export const listDirectory = (
  ownerId: string,
  driveId: string,
  parentId?: string,
): Promise<DirectoryListing> =>
  withDriveLock(driveId, async () => {
    const { index } = await context(ownerId, driveId);
    return {
      entries: (index.childrenByParent.get(parentId ?? null) ?? []).map(
        toEntry,
      ),
      ancestors: ancestors(index, parentId).map(({ id, name }) => ({
        id,
        name,
      })),
    };
  });

export const createFile = (
  ownerId: string,
  driveId: string,
  input: CreateFileInput,
) =>
  withDriveLock(driveId, async () => {
    const { drive, records, index } = await context(ownerId, driveId);
    checkDestination(index, input.parentId, input.name);
    const bytes = Buffer.from(
      input.kind === "directory" ? "" : input.content,
      "utf8",
    );
    if (input.kind !== "directory") validateText(input.name, bytes);
    checkQuota(records, drive.capacity, bytes.length);
    const id = randomUUID();
    const blobId =
      input.kind === "directory"
        ? null
        : await publishBlob(ownerId, driveId, bytes, drive.capacity);
    await persistFileChange({
      ownerId,
      driveId,
      insert: [
        {
          id,
          driveId,
          parentId: input.parentId,
          name: input.name,
          kind: input.kind === "directory" ? "directory" : "file",
          blobId,
          size: bytes.length,
        },
      ],
      audit: audit(ownerId, drive, "file.create", { id, name: input.name }),
    });
  });

export const uploadFile = (
  ownerId: string,
  driveId: string,
  parentId: string | undefined,
  name: string,
  bytes: Buffer,
) =>
  withDriveLock(driveId, async () => {
    const { drive, records, index } = await context(ownerId, driveId);
    checkDestination(index, parentId, name);
    if (bytes.length > MAX_FILE_BYTES)
      throw new FileOperationError("limit_exceeded", "Файл превышает 10 МиБ");
    checkQuota(records, drive.capacity, bytes.length);
    const id = randomUUID();
    const blobId = await publishBlob(ownerId, driveId, bytes, drive.capacity);
    await persistFileChange({
      ownerId,
      driveId,
      insert: [
        {
          id,
          driveId,
          parentId,
          name,
          kind: "file",
          blobId,
          size: bytes.length,
        },
      ],
      audit: audit(ownerId, drive, "file.upload", { id, name }),
    });
  });

export const readFileContent = (
  ownerId: string,
  driveId: string,
  fileId: string,
) =>
  withDriveLock(driveId, async () => {
    const { drive, index } = await context(ownerId, driveId);
    const file = entryById(index, fileId);
    const content = validateText(
      file.name,
      await contentOf(ownerId, driveId, file),
    );
    await recordFileAudit(audit(ownerId, drive, "file.read", file));
    return { content };
  });

const descendants = (
  index: FileIndex<FileRecord>,
  root: FileRecord,
): FileRecord[] => {
  const result = [root];
  const ids = new Set([root.id]);
  for (let cursor = 0; cursor < result.length; cursor++) {
    const parent = result[cursor];
    if (!parent) continue;
    for (const record of index.childrenByParent.get(parent.id) ?? [])
      if (!ids.has(record.id)) {
        ids.add(record.id);
        result.push(record);
      }
  }
  return result;
};
export const deleteFile = (ownerId: string, driveId: string, fileId: string) =>
  withDriveLock(driveId, async () => {
    const { drive, index } = await context(ownerId, driveId);
    const file = entryById(index, fileId);
    const removed = descendants(index, file);
    await persistFileChange({
      ownerId,
      driveId,
      remove: removed.map((entry) => entry.id),
      audit: audit(ownerId, drive, "file.delete", file),
    });
    await cleanBlobs(
      ownerId,
      driveId,
      removed.map((entry) => entry.blobId),
    );
  });

export const downloadFile = (
  ownerId: string,
  driveId: string,
  fileId: string,
) =>
  withDriveLock(driveId, async () => {
    const { drive, index } = await context(ownerId, driveId);
    const file = entryById(index, fileId);
    const bytes = await contentOf(ownerId, driveId, file);
    await recordFileAudit(audit(ownerId, drive, "file.download", file));
    return { name: file.name, bytes };
  });

export const archiveFile = (
  ownerId: string,
  driveId: string,
  fileId: string,
  name: string,
) =>
  withDriveLock(driveId, async () => {
    const { drive, records, index } = await context(ownerId, driveId);
    const file = entryById(index, fileId);
    checkDestination(index, file.parentId, name);
    const selected = descendants(index, file);
    if (
      selected.reduce((sum, entry) => sum + entry.size, 0) > MAX_ARCHIVE_BYTES
    ) {
      throw new FileOperationError(
        "limit_exceeded",
        "Слишком много данных для ZIP",
      );
    }
    if (selected.length > MAX_ENTRIES)
      throw new FileOperationError(
        "limit_exceeded",
        "В ZIP допускается до 1000 элементов",
      );
    const entries: ArchiveEntry[] = [];
    for (const item of selected) {
      const chain = ancestors(index, item.parentId);
      const start = chain.findIndex((entry) => entry.id === file.id);
      const path =
        item.id === file.id
          ? item.name
          : [...chain.slice(start).map((entry) => entry.name), item.name].join(
              "/",
            );
      entries.push({
        path,
        directory: item.kind === "directory",
        content:
          item.kind === "file"
            ? await contentOf(ownerId, driveId, item)
            : new Uint8Array(),
      });
    }
    const bytes = await createArchive(entries);
    checkQuota(records, drive.capacity, bytes.length);
    const id = randomUUID();
    const blobId = await publishBlob(ownerId, driveId, bytes, drive.capacity);
    await persistFileChange({
      ownerId,
      driveId,
      insert: [
        {
          id,
          driveId,
          parentId: file.parentId,
          name,
          kind: "file",
          blobId,
          size: bytes.length,
        },
      ],
      audit: audit(ownerId, drive, "file.archive", { id, name }),
    });
  });

export const extractFile = (
  ownerId: string,
  driveId: string,
  fileId: string,
  name: string,
) =>
  withDriveLock(driveId, async () => {
    const { drive, records, index } = await context(ownerId, driveId);
    const file = entryById(index, fileId);
    checkDestination(index, file.parentId, name);
    const entries = await extractArchive(
      await contentOf(ownerId, driveId, file),
    );
    checkQuota(
      records,
      drive.capacity,
      entries.reduce((sum, entry) => sum + entry.content.length, 0),
    );
    const rootId = randomUUID();
    const insert: NewFileRecord[] = [
      { id: rootId, driveId, parentId: file.parentId, name, kind: "directory" },
    ];
    const directories = new Map([["", rootId]]);
    const directoryId = (path: string): string => {
      const existing = directories.get(path);
      if (existing) return existing;
      const parts = path.split("/");
      const itemName = parts.pop();
      if (!itemName)
        throw new FileOperationError(
          "invalid_content",
          "Некорректный путь ZIP",
        );
      const parentId = directoryId(parts.join("/"));
      const id = randomUUID();
      directories.set(path, id);
      insert.push({ id, driveId, parentId, name: itemName, kind: "directory" });
      return id;
    };
    const prepared: { item: NewFileRecord; content: Uint8Array }[] = [];
    const baseDepth = ancestors(index, file.parentId).length + 1;
    for (const entry of entries) {
      const parts = entry.path.split("/");
      if (baseDepth + parts.length > MAX_DEPTH)
        throw new FileOperationError(
          "invalid_content",
          "Превышена глубина папок",
        );
      if (entry.directory) {
        directoryId(entry.path);
        continue;
      }
      const itemName = parts.pop();
      if (!itemName)
        throw new FileOperationError("invalid_content", "Некорректное имя ZIP");
      const parentId = directoryId(parts.join("/"));
      const item: NewFileRecord = {
        id: randomUUID(),
        driveId,
        parentId,
        name: itemName,
        kind: "file",
        size: entry.content.length,
      };
      insert.push(item);
      prepared.push({ item, content: entry.content });
    }
    if (insert.length > MAX_ENTRIES + 1)
      throw new FileOperationError(
        "limit_exceeded",
        "Слишком много элементов ZIP, включая неявные папки",
      );
    const blobIds = await publishBlobs(
      ownerId,
      driveId,
      prepared.map((entry) => entry.content),
      drive.capacity,
    );
    for (const [index, entry] of prepared.entries()) {
      const blobId = blobIds[index];
      if (!blobId) throw new Error("Missing published ZIP content");
      entry.item.blobId = blobId;
    }
    await persistFileChange({
      ownerId,
      driveId,
      insert,
      audit: audit(ownerId, drive, "file.extract", { id: rootId, name }),
    });
  });
