import { mkdir, mkdtemp, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  UnsafePathError,
  resolveExistingStoragePath,
  resolveStoragePath,
} from "../../server/utils/paths";

describe("storage paths", () => {
  it("resolves a relative path inside the storage root", () => {
    expect(resolveStoragePath("C:/storage", "user-1/report.pdf")).toContain(
      "storage",
    );
  });

  it("rejects path traversal and absolute paths", () => {
    expect(() => resolveStoragePath("C:/storage", "../secret.txt")).toThrow(
      UnsafePathError,
    );
    expect(() => resolveStoragePath("C:/storage", "C:/secret.txt")).toThrow(
      UnsafePathError,
    );
  });

  it("rejects symbolic links that resolve outside the storage root", async () => {
    const base = await mkdtemp(join(tmpdir(), "file-manager-"));
    const root = join(base, "storage");
    const outside = join(base, "outside");
    await mkdir(root);
    await mkdir(outside);
    await symlink(outside, join(root, "escape"), "junction");

    await expect(resolveExistingStoragePath(root, "escape")).rejects.toThrow(
      UnsafePathError,
    );
  });
});
