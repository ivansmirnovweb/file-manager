import { MAX_TEXT_BYTES } from "#shared/schemas/files";
import { findDriveById } from "../drives/drives.repository";
import {
  commitFileChange,
  findFiles,
  isBlobReferenced,
  recordFileAudit,
  type FileRecord,
} from "./files.repository";
import {
  downloadFile,
  readFileContent,
  updateFileContent,
} from "./files.service";
import { publishBlob, readBlob, removeBlob } from "./files.storage";

jest.mock("../drives/drives.repository", () => ({ findDriveById: jest.fn() }));
jest.mock("./files.repository", () => ({
  commitFileChange: jest.fn(),
  findFiles: jest.fn(),
  isBlobReferenced: jest.fn(),
  recordFileAudit: jest.fn(),
}));
jest.mock("./files.storage", () => ({
  publishBlob: jest.fn(),
  readBlob: jest.fn(),
  removeBlob: jest.fn(),
}));

const drive = {
  id: "drive",
  ownerId: "owner",
  name: "Диск",
  capacity: MAX_TEXT_BYTES,
  createdAt: new Date(0),
};
const file: FileRecord = {
  id: "file",
  driveId: drive.id,
  parentId: null,
  name: "file.txt",
  kind: "file",
  blobId: "old-blob",
  size: 3,
  version: 1,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const save = (content: string, expectedVersion = 1) =>
  updateFileContent(drive.ownerId, drive.id, file.id, {
    content,
    expectedVersion,
  });

describe("updateFileContent", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(findDriveById).mockResolvedValue(drive);
    jest.mocked(findFiles).mockResolvedValue([file]);
    jest.mocked(publishBlob).mockResolvedValue("new-blob");
    jest.mocked(isBlobReferenced).mockResolvedValue(false);
    jest.mocked(commitFileChange).mockImplementation(async (_, __, prepare) => {
      prepare({ drive, records: [file] });
    });
  });

  it.each([
    ["file.txt", ""],
    ["file.txt", "я".repeat(MAX_TEXT_BYTES / 2)],
    ["file.json", '{"ключ":"значение"}'],
    ["file.xml", "<note>текст</note>"],
  ])("persists and reads back %s", async (name, content) => {
    let storedFile = { ...file, name };
    jest.mocked(findFiles).mockResolvedValue([storedFile]);
    jest.mocked(commitFileChange).mockImplementation(async (_, __, prepare) => {
      const change = prepare({ drive, records: [storedFile] });

      expect(change.audit).toMatchObject({
        action: "file.update",
        fileId: file.id,
      });
      expect(change.replaceContent).toEqual({
        fileId: file.id,
        size: Buffer.byteLength(content, "utf8"),
        blobId: "new-blob",
        expectedVersion: 1,
      });
      storedFile = {
        ...storedFile,
        size: Buffer.byteLength(content, "utf8"),
        blobId: "new-blob",
        version: 2,
      };
      jest.mocked(findFiles).mockResolvedValue([storedFile]);
    });
    const bytes = Buffer.from(content, "utf8");
    jest.mocked(readBlob).mockResolvedValue(bytes);

    await expect(save(content)).resolves.toEqual({ content, version: 2 });
    expect(publishBlob).toHaveBeenCalledWith(
      drive.ownerId,
      drive.id,
      bytes,
      drive.capacity,
    );
    expect(commitFileChange).toHaveBeenCalledTimes(1);
    expect(removeBlob).toHaveBeenCalledWith(
      drive.ownerId,
      drive.id,
      file.blobId,
    );
    await expect(
      readFileContent(drive.ownerId, drive.id, file.id),
    ).resolves.toEqual({ content, version: 2 });
    await expect(
      downloadFile(drive.ownerId, drive.id, file.id),
    ).resolves.toEqual({ name, bytes });
    expect(readBlob).toHaveBeenLastCalledWith(
      drive.ownerId,
      drive.id,
      "new-blob",
      bytes.length,
    );
    expect(recordFileAudit).toHaveBeenCalledTimes(2);
  });

  it("counts only the size difference against the quota", async () => {
    const fullDrive = { ...drive, capacity: file.size };
    jest.mocked(findDriveById).mockResolvedValue(fullDrive);
    jest.mocked(commitFileChange).mockImplementation(async (_, __, prepare) => {
      prepare({ drive: fullDrive, records: [file] });
    });

    await expect(save("abc")).resolves.toMatchObject({ version: 2 });
    jest.mocked(publishBlob).mockClear();
    await expect(save("abcd")).rejects.toMatchObject({
      code: "quota_exceeded",
    });
    expect(publishBlob).not.toHaveBeenCalled();
  });

  it.each([
    ["missing file", [], "hello", 1, "not_found"],
    ["stale version", [file], "hello", 2, "version_conflict"],
    [
      "invalid JSON",
      [{ ...file, name: "file.json" }],
      "{",
      1,
      "invalid_content",
    ],
    [
      "invalid XML",
      [{ ...file, name: "file.xml" }],
      "<note>",
      1,
      "invalid_content",
    ],
  ] as const)(
    "rejects %s before storage",
    async (_, records, content, version, code) => {
      jest.mocked(findFiles).mockResolvedValue([...records]);
      await expect(save(content, version)).rejects.toMatchObject({ code });
      expect(publishBlob).not.toHaveBeenCalled();
      expect(commitFileChange).not.toHaveBeenCalled();
    },
  );

  it("checks ownership before loading file records", async () => {
    jest.mocked(findDriveById).mockReset();
    await expect(
      updateFileContent("other-owner", drive.id, file.id, {
        content: "hello",
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(findFiles).not.toHaveBeenCalled();
    expect(publishBlob).not.toHaveBeenCalled();
  });

  it("rechecks the version in the transaction", async () => {
    jest.mocked(commitFileChange).mockImplementation(async (_, __, prepare) => {
      prepare({ drive, records: [{ ...file, version: 2 }] });
    });

    await expect(save("first")).rejects.toMatchObject({
      code: "version_conflict",
    });
    expect(publishBlob).toHaveBeenCalledTimes(1);
    expect(removeBlob).not.toHaveBeenCalled();
  });

  it("rechecks the quota in the transaction", async () => {
    const fullDrive = { ...drive, capacity: file.size };
    jest.mocked(commitFileChange).mockImplementation(async (_, __, prepare) => {
      prepare({ drive: fullDrive, records: [file] });
    });

    await expect(save("hello")).rejects.toMatchObject({
      code: "quota_exceeded",
    });
    expect(publishBlob).toHaveBeenCalledTimes(1);
    expect(removeBlob).not.toHaveBeenCalled();
  });

  it("rejects a second save from the same version", async () => {
    let current = file;
    jest.mocked(commitFileChange).mockImplementation(async (_, __, prepare) => {
      prepare({ drive, records: [current] });
      current = { ...current, version: 2, blobId: "new-blob" };
      jest.mocked(findFiles).mockResolvedValue([current]);
    });

    const results = await Promise.allSettled([save("first"), save("second")]);

    expect(results).toEqual([
      { status: "fulfilled", value: { content: "first", version: 2 } },
      {
        status: "rejected",
        reason: expect.objectContaining({ code: "version_conflict" }),
      },
    ]);
    expect(publishBlob).toHaveBeenCalledTimes(1);
    expect(commitFileChange).toHaveBeenCalledTimes(1);
  });

  it("keeps the previous blob when publishing or committing fails", async () => {
    jest.mocked(publishBlob).mockRejectedValueOnce(new Error("write failed"));
    await expect(save("hello")).rejects.toThrow("write failed");
    expect(commitFileChange).not.toHaveBeenCalled();

    jest
      .mocked(commitFileChange)
      .mockRejectedValueOnce(new Error("audit failed"));
    await expect(save("hello")).rejects.toThrow("audit failed");
    expect(removeBlob).not.toHaveBeenCalled();

    jest.mocked(readBlob).mockResolvedValue(Buffer.from("old"));
    await expect(
      readFileContent(drive.ownerId, drive.id, file.id),
    ).resolves.toEqual({
      content: "old",
      version: 1,
    });
  });

  it("returns the saved version even when cleanup fails", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    jest.mocked(removeBlob).mockRejectedValueOnce(new Error("cleanup failed"));
    try {
      await expect(save("hello")).resolves.toEqual({
        content: "hello",
        version: 2,
      });
      expect(warn).toHaveBeenCalledWith("Files blob cleanup failed", {
        driveId: drive.id,
        blobId: file.blobId,
      });
    } finally {
      warn.mockRestore();
    }
  });
});
