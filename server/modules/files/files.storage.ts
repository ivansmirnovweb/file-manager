import { randomUUID } from "node:crypto";
import { constants, type Stats } from "node:fs";
import {
  lstat,
  open,
  readdir,
  rename,
  unlink,
  type FileHandle,
} from "node:fs/promises";
import { join } from "node:path";
import { MAX_FILE_BYTES } from "#shared/schemas/files";
import {
  getSafeDriveDirectory,
  safeStorageDirectory,
} from "../drives/drives.storage";
import { FileOperationError } from "./files.errors";

const STORAGE_HEADROOM_BYTES = 100 * 1024 * 1024;
const MAX_STORED_BLOBS = 20_000;
// O_NOFOLLOW и O_NONBLOCK добавляем, если платформа их поддерживает.
const READ_BLOB_FLAGS =
  constants.O_RDONLY |
  (constants.O_NOFOLLOW ?? 0) |
  (constants.O_NONBLOCK ?? 0);

const isStoredFile = (stats: Stats) =>
  stats.isFile() && !stats.isSymbolicLink() && stats.nlink === 1;

const identifier = (value: string) => {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u.test(
      value,
    )
  )
    throw new Error("Invalid blob identifier");
  return value;
};

export const publishBlobs = async (
  ownerId: string,
  driveId: string,
  contents: Uint8Array[],
  capacity: number,
): Promise<string[]> => {
  if (contents.some((content) => content.byteLength > MAX_FILE_BYTES)) {
    throw new FileOperationError("limit_exceeded", "Файл превышает 10 МиБ");
  }

  const directory = await getSafeDriveDirectory(ownerId, driveId);
  const staging = await safeStorageDirectory(
    ["users", ownerId, driveId, ".staging"],
    true,
  );
  await assertStorageCapacity(directory, staging, contents, capacity);

  const blobIds: string[] = [];
  for (const content of contents) {
    const blobId = randomUUID();
    const temporary = join(staging, blobId);

    await writeStagedBlob(temporary, content);
    await getSafeDriveDirectory(ownerId, driveId);
    // После переноса файл сохраняется и при неопределённом результате COMMIT.
    await rename(temporary, join(directory, blobId));
    blobIds.push(blobId);
  }

  if (process.platform !== "win32") {
    const directoryHandle = await open(directory, constants.O_RDONLY);
    try {
      await directoryHandle.sync();
    } finally {
      await directoryHandle.close();
    }
  }

  return blobIds;
};

export const publishBlob = async (
  ownerId: string,
  driveId: string,
  content: Uint8Array,
  capacity: number,
): Promise<string> => {
  const [id] = await publishBlobs(ownerId, driveId, [content], capacity);
  if (!id) throw new Error("Missing published blob");
  return id;
};

const assertStorageCapacity = async (
  directory: string,
  staging: string,
  contents: Uint8Array[],
  capacity: number,
) => {
  let occupiedBytes = 0;
  let storedBlobs = 0;

  // Физический лимит учитывает временные файлы и остатки после сбоев записи в БД.
  for (const parent of [directory, staging]) {
    const names = await readdir(parent);
    for (const name of names) {
      if (parent === directory && name === ".staging") continue;

      const stats = await lstat(join(parent, name));
      if (!isStoredFile(stats)) {
        throw new Error("Unsafe storage entry");
      }

      occupiedBytes += stats.size;
      storedBlobs++;
    }
  }

  const incomingBytes = contents.reduce(
    (sum, item) => sum + item.byteLength,
    0,
  );
  if (
    occupiedBytes + incomingBytes > capacity + STORAGE_HEADROOM_BYTES ||
    storedBlobs + contents.length > MAX_STORED_BLOBS
  ) {
    throw new FileOperationError(
      "storage_full",
      "В хранилище накопились временные данные. Требуется обслуживание.",
    );
  }
};

const writeStagedBlob = async (path: string, content: Uint8Array) => {
  const handle = await open(path, "wx", 0o600);
  try {
    await handle.writeFile(content);
    await handle.sync();
  } catch (error) {
    await handle.close();
    await unlink(path).catch(() => {});
    throw error;
  }

  await handle.close();
};

export const readBlob = async (
  ownerId: string,
  driveId: string,
  blobId: string,
  expectedSize: number,
): Promise<Buffer> => {
  const path = join(
    await getSafeDriveDirectory(ownerId, driveId),
    identifier(blobId),
  );
  const before = await lstat(path);
  const sizeIsValid =
    before.size === expectedSize && before.size <= MAX_FILE_BYTES;
  if (!isStoredFile(before) || !sizeIsValid) {
    throw new Error("Unsafe or inconsistent stored file");
  }

  const handle = await open(path, READ_BLOB_FLAGS);
  try {
    const opened = await handle.stat();
    // Сверяем устройство и inode, чтобы заметить подмену между lstat и open.
    const sameFile = opened.dev === before.dev && opened.ino === before.ino;
    const regularFile = opened.isFile() && opened.nlink === 1;
    if (!sameFile || !regularFile || opened.size !== expectedSize) {
      throw new Error("Stored file changed");
    }

    const bytes = await readExactBytes(handle, expectedSize);
    const after = await handle.stat();
    if (after.size !== expectedSize) {
      throw new Error("Stored file changed");
    }

    return bytes;
  } finally {
    await handle.close();
  }
};

const readExactBytes = async (handle: FileHandle, size: number) => {
  const buffer = Buffer.alloc(size);
  let offset = 0;

  while (offset < size) {
    const { bytesRead } = await handle.read(
      buffer,
      offset,
      size - offset,
      offset,
    );
    if (bytesRead === 0) throw new Error("Incomplete stored file");

    offset += bytesRead;
  }

  return buffer;
};

export const removeBlob = async (
  ownerId: string,
  driveId: string,
  blobId: string,
): Promise<void> => {
  const path = join(
    await getSafeDriveDirectory(ownerId, driveId),
    identifier(blobId),
  );
  const stats = await lstat(path);
  if (!isStoredFile(stats)) {
    throw new Error("Unsafe stored file");
  }

  await unlink(path);
};
