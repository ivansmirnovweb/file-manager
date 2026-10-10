import { lstat, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

export class UnsafePathError extends Error {
  constructor(message = "The requested path is outside the storage root.") {
    super(message);
    this.name = "UnsafePathError";
  }
}

function isWithinRoot(root: string, candidate: string) {
  const rel = relative(root, candidate);
  return (
    rel === "" ||
    (!rel.startsWith(`..${sep}`) && rel !== ".." && !isAbsolute(rel))
  );
}

export function resolveStoragePath(storageRoot: string, userPath: string) {
  if (!userPath || isAbsolute(userPath) || userPath.includes("\0")) {
    throw new UnsafePathError();
  }

  const root = resolve(storageRoot);
  const candidate = resolve(root, userPath);
  if (!isWithinRoot(root, candidate)) {
    throw new UnsafePathError();
  }

  return candidate;
}

export async function resolveExistingStoragePath(
  storageRoot: string,
  userPath: string,
) {
  const root = await realpath(storageRoot);
  const candidate = resolveStoragePath(root, userPath);
  const realCandidate = await realpath(candidate);

  if (!isWithinRoot(root, realCandidate)) {
    throw new UnsafePathError(
      "Symbolic links outside the storage root are not allowed.",
    );
  }

  return realCandidate;
}

export async function assertSafeParentDirectory(
  storageRoot: string,
  userPath: string,
) {
  const candidate = resolveStoragePath(storageRoot, userPath);
  const root = await realpath(storageRoot);
  let current = candidate;

  while (current !== root) {
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) {
        const resolved = await realpath(current);
        if (!isWithinRoot(root, resolved)) {
          throw new UnsafePathError(
            "Symbolic links outside the storage root are not allowed.",
          );
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
    current = resolve(current, "..");
  }

  return candidate;
}
