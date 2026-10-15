import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir, rename, unlink } from "node:fs/promises";
import { join } from "node:path";
import { MAX_ARCHIVE_BYTES, MAX_FILE_BYTES } from "#shared/schemas/files";
import {
  getSafeDriveDirectory,
  safeStorageDirectory,
} from "../drives/drives.storage";
import { FileOperationError } from "./files.errors";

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
  if (contents.some((content) => content.byteLength > MAX_FILE_BYTES))
    throw new FileOperationError("limit_exceeded", "Файл превышает 10 МиБ");
  const directory = await getSafeDriveDirectory(ownerId, driveId);
  const staging = await safeStorageDirectory(
    ["users", ownerId, driveId, ".staging"],
    true,
  );
  // Preserve uncertain leftovers, but bound their physical storage too.
  let occupied = 0;
  let count = 0;
  for (const parent of [directory, staging]) {
    for (const name of await readdir(parent)) {
      if (parent === directory && name === ".staging") continue;
      const stats = await lstat(join(parent, name));
      if (!stats.isFile() || stats.isSymbolicLink() || stats.nlink !== 1)
        throw new Error("Unsafe storage entry");
      occupied += stats.size;
      count++;
    }
  }
  if (
    occupied + contents.reduce((sum, content) => sum + content.byteLength, 0) >
      capacity + MAX_ARCHIVE_BYTES ||
    count + contents.length > 20_000
  ) {
    throw new FileOperationError(
      "storage_full",
      "В хранилище накопились временные данные. Требуется обслуживание.",
    );
  }
  const blobIds: string[] = [];
  for (const content of contents) {
    const blobId = randomUUID();
    const temporary = join(staging, blobId);
    const handle = await open(temporary, "wx", 0o600);
    try {
      await handle.writeFile(content);
      await handle.sync();
    } catch (error) {
      await handle.close();
      await unlink(temporary).catch(() => {});
      throw error;
    }
    await handle.close();
    await getSafeDriveDirectory(ownerId, driveId);
    // Published blobs survive ambiguous DB errors; never guess whether COMMIT succeeded.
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
  if (
    !before.isFile() ||
    before.isSymbolicLink() ||
    before.nlink !== 1 ||
    before.size !== expectedSize ||
    before.size > MAX_FILE_BYTES
  )
    throw new Error("Unsafe or inconsistent stored file");
  const handle = await open(
    path,
    constants.O_RDONLY |
      (constants.O_NOFOLLOW ?? 0) |
      (constants.O_NONBLOCK ?? 0),
  );
  try {
    const stats = await handle.stat();
    if (
      !stats.isFile() ||
      stats.nlink !== 1 ||
      stats.ino !== before.ino ||
      stats.dev !== before.dev ||
      stats.size !== expectedSize
    )
      throw new Error("Stored file changed");
    const buffer = Buffer.alloc(expectedSize);
    let offset = 0;
    while (offset < buffer.length) {
      const result = await handle.read(
        buffer,
        offset,
        buffer.length - offset,
        offset,
      );
      if (result.bytesRead === 0) throw new Error("Incomplete stored file");
      offset += result.bytesRead;
    }
    if ((await handle.stat()).size !== expectedSize)
      throw new Error("Stored file changed");
    return buffer;
  } finally {
    await handle.close();
  }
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
  if (!stats.isFile() || stats.isSymbolicLink() || stats.nlink !== 1)
    throw new Error("Unsafe stored file");
  await unlink(path);
};
