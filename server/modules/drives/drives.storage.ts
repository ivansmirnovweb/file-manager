import { randomUUID } from "node:crypto";
import { lstat, mkdir, readdir, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

import { env } from "~~/env";

const isErrorCode = (error: unknown, code: string): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === code;

const getDrivePath = (ownerId: string, driveId: string): string =>
  resolve(env.FILE_STORAGE_ROOT, "users", ownerId, driveId);

const getUsedBytes = async (directory: string): Promise<number> => {
  let stats;

  try {
    stats = await lstat(directory);
  } catch (error) {
    if (isErrorCode(error, "ENOENT")) {
      return 0;
    }

    throw error;
  }

  if (!stats.isDirectory()) {
    throw new Error("Invalid drive directory");
  }

  const entries = await readdir(directory, { withFileTypes: true });

  let usedBytes = 0;

  for (const entry of entries) {
    const path = join(directory, entry.name);
    const entryStats = await lstat(path);

    if (entryStats.isDirectory()) {
      usedBytes += await getUsedBytes(path);
      continue;
    }

    if (entryStats.isFile()) {
      usedBytes += entryStats.size;
      continue;
    }

    throw new Error("Unsupported file system entry");
  }

  return usedBytes;
};

export const getDriveUsedBytes = (
  ownerId: string,
  driveId: string,
): Promise<number> => getUsedBytes(getDrivePath(ownerId, driveId));

export const createDriveDirectory = async (
  ownerId: string,
  driveId: string,
): Promise<void> => {
  const userDirectory = resolve(env.FILE_STORAGE_ROOT, "users", ownerId);

  await mkdir(userDirectory, { recursive: true });
  await mkdir(getDrivePath(ownerId, driveId));
};

export const moveDriveToTrash = async (
  ownerId: string,
  driveId: string,
): Promise<string | undefined> => {
  const trashDirectory = resolve(env.FILE_STORAGE_ROOT, ".trash", ownerId);
  const trashPath = join(trashDirectory, `${driveId}-${randomUUID()}`);

  await mkdir(trashDirectory, { recursive: true });

  try {
    await rename(getDrivePath(ownerId, driveId), trashPath);
    return trashPath;
  } catch (error) {
    if (isErrorCode(error, "ENOENT")) {
      return undefined;
    }

    throw error;
  }
};

export const restoreDriveFromTrash = (
  ownerId: string,
  driveId: string,
  trashPath: string,
): Promise<void> => rename(trashPath, getDrivePath(ownerId, driveId));

export const removeTrashedDrive = (trashPath: string): Promise<void> =>
  rm(trashPath, { recursive: true, force: true });
