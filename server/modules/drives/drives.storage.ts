import { randomUUID } from "node:crypto";
import { lstat, mkdir, realpath, rename, rm } from "node:fs/promises";
import { join, parse, relative, resolve, sep } from "node:path";
import { env } from "~~/env";

const isMissing = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "ENOENT";

// Check every ancestor, including junctions above the configured root.
export const safeStorageDirectory = async (
  segments: string[],
  create = false,
): Promise<string> => {
  if (
    segments.some(
      (segment) =>
        !/^(?:users|\.trash|\.staging|[0-9a-f-]{36})$/u.test(segment),
    )
  )
    throw new Error("Invalid storage identifier");
  const root = resolve(env.FILE_STORAGE_ROOT);
  const target = resolve(root, ...segments);
  const outside = relative(root, target);
  if (outside.startsWith(`..${sep}`) || outside === "..")
    throw new Error("Storage confinement failed");
  const volume = parse(target).root;
  let current = volume;
  for (const segment of target
    .slice(volume.length)
    .split(sep)
    .filter(Boolean)) {
    current = join(current, segment);
    let stats;
    try {
      stats = await lstat(current);
    } catch (error) {
      if (
        !create ||
        !isMissing(error) ||
        relative(root, current).startsWith("..")
      )
        throw error;
      try {
        await mkdir(current, { mode: 0o700 });
      } catch (mkdirError) {
        if (!(
          typeof mkdirError === "object" &&
          mkdirError !== null &&
          "code" in mkdirError &&
          mkdirError.code === "EEXIST"
        ))
          throw mkdirError;
      }
      stats = await lstat(current);
    }
    if (stats.isSymbolicLink() || !stats.isDirectory())
      throw new Error("Unsafe storage directory");
    const actual = await realpath(current);
    const expected = resolve(current);
    if (
      process.platform === "win32"
        ? actual.toLowerCase() !== expected.toLowerCase()
        : actual !== expected
    )
      throw new Error("Storage path changed");
  }
  return target;
};
export const getSafeDriveDirectory = (ownerId: string, driveId: string) =>
  safeStorageDirectory(["users", ownerId, driveId]);
export const createDriveDirectory = async (
  ownerId: string,
  driveId: string,
): Promise<void> => {
  await safeStorageDirectory(["users", ownerId, driveId], true);
};
export const moveDriveToTrash = async (
  ownerId: string,
  driveId: string,
): Promise<string> => {
  const source = await getSafeDriveDirectory(ownerId, driveId);
  const trash = await safeStorageDirectory([".trash", ownerId], true);
  const destination = join(trash, randomUUID());
  await rename(source, destination);
  return destination;
};
export const removeTrashedDrive = (trashPath: string): Promise<void> =>
  rm(trashPath, { recursive: true });
