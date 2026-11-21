import {
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
  type ZipWriterAddDataOptions,
  type ZipWriterConstructorOptions,
} from "@zip.js/zip.js";
import type * as FileSchemas from "#shared/schemas/files";
import { createArchive, extractArchive } from "./index";

jest.mock("#shared/schemas/files", () => ({
  ...jest.requireActual<typeof FileSchemas>("#shared/schemas/files"),
}));

const fileLimits = jest.requireMock<typeof FileSchemas>(
  "#shared/schemas/files",
);

// Фикстура создана прежним Zip + ZipDeflate из fflate 0.8.3.
const LEGACY_ZIP = Buffer.from(
  "UEsDBBQACAgIAGJidV0AAAAAAAAAAAAAAAAPAAAA0LfQsNC80LXRgtC60LgvAwBQSwcIAAAAAAIAAAAAAAAAUEsDBBQACAgIAGJidV0AAAAAAAAAAAAAAAAdAAAA0LfQsNC80LXRgtC60Lgv0YLQtdC60YHRgi50eHS7MP9iw4UdFzZd2HqxSREAUEsHCII+EBcQAAAADQAAAFBLAQIUABQACAgIAGJidV0AAAAAAgAAAAAAAAAPAAAAAAAAAAAAAAAAAAAAAADQt9Cw0LzQtdGC0LrQuC9QSwECFAAUAAgICABiYnVdgj4QFxAAAAANAAAAHQAAAAAAAAAAAAAAAAA/AAAA0LfQsNC80LXRgtC60Lgv0YLQtdC60YHRgi50eHRQSwUGAAAAAAIAAgCIAAAAmgAAAAAA",
  "base64",
);

const EMPTY_FOLDER = {
  path: "заметки",
  directory: true,
  content: Buffer.alloc(0),
};
const TEXT_FILE = {
  path: "заметки/текст.txt",
  directory: false,
  content: Buffer.from("Привет!", "utf8"),
};

const writeFixture = async (
  files: { name: string; options?: ZipWriterAddDataOptions }[],
  options?: ZipWriterConstructorOptions,
) => {
  const writer = new ZipWriter(new Uint8ArrayWriter(), {
    useWebWorkers: false,
    ...options,
  });

  for (const file of files) {
    await writer.add(
      file.name,
      new Uint8ArrayReader(Buffer.from("текст", "utf8")),
      file.options,
    );
  }

  return Buffer.from(await writer.close());
};

afterEach(() => jest.restoreAllMocks());

describe("archive compatibility", () => {
  it("reads an archive from the previous fflate writer", async () => {
    await expect(extractArchive(LEGACY_ZIP)).resolves.toEqual([
      EMPTY_FOLDER,
      TEXT_FILE,
    ]);
  });

  it("round-trips the original bytes, Cyrillic paths and an empty directory", async () => {
    const entries = [
      EMPTY_FOLDER,
      TEXT_FILE,
      { ...EMPTY_FOLDER, path: "заметки/пусто" },
    ];
    const bytes = await createArchive(entries);

    await expect(extractArchive(Buffer.from(bytes))).resolves.toEqual(entries);
  });
});

describe("archive validation", () => {
  it("rejects an input with no ZIP structure", async () => {
    await expect(extractArchive(Buffer.from("не архив"))).rejects.toMatchObject(
      {
        code: "invalid_content",
      },
    );
  });

  it("rejects a file used as the parent of another archive entry", async () => {
    const bytes = await writeFixture([
      { name: "note.txt/child.txt" },
      { name: "note.txt" },
    ]);

    await expect(extractArchive(bytes)).rejects.toMatchObject({
      code: "invalid_content",
    });
  });

  it("rejects special Unix file types", async () => {
    const bytes = await writeFixture([
      { name: "pipe", options: { unixMode: 0o010644 } },
    ]);

    await expect(extractArchive(bytes)).rejects.toMatchObject({
      code: "invalid_content",
    });
  });

  it("rejects ZIP64 archives even when entry data is small", async () => {
    const bytes = await writeFixture([{ name: "note.txt" }], { zip64: true });

    await expect(extractArchive(bytes)).rejects.toMatchObject({
      code: "invalid_content",
    });
  });
});

describe("archive limits", () => {
  it("aborts extraction if the stream exceeds the declared size", async () => {
    const reader = new ZipReader(new Uint8ArrayReader(LEGACY_ZIP));
    const entries = await reader.getEntries();
    await reader.close();
    const entry = entries.find((candidate) => !candidate.directory);
    if (!entry || entry.directory) throw new Error("Missing fixture file");

    // Подменяем поток библиотеки обычными байтами, оставляя метаданные корректными.
    const onAbort = jest.fn();
    const getData = jest
      .spyOn(entry, "getData")
      .mockImplementation(async (writer, options) => {
        if (!("writable" in writer) || !writer.writable)
          throw new Error("Expected a writable stream");

        options?.signal?.addEventListener("abort", onAbort);
        const destination = writer.writable.getWriter();
        try {
          await destination.write(TEXT_FILE.content);
          await destination.write(Buffer.from("!"));
        } finally {
          destination.releaseLock();
        }
      });
    jest
      .spyOn(ZipReader.prototype, "getEntriesGenerator")
      .mockImplementation(async function* () {
        yield entry;
        return true;
      });

    await expect(extractArchive(LEGACY_ZIP)).rejects.toMatchObject({
      code: "invalid_content",
    });
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(getData).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ checkCrc32: true }),
    );
  });

  it("rejects entries whose total unpacked bytes exceed the archive limit", async () => {
    const otherFile = { ...TEXT_FILE, path: "другая.txt" };
    const bytes = await createArchive([TEXT_FILE, otherFile]);
    const contentLimit =
      TEXT_FILE.content.length + otherFile.content.length - 1;
    jest.replaceProperty(fileLimits, "MAX_ARCHIVE_BYTES", contentLimit);

    await expect(extractArchive(Buffer.from(bytes))).rejects.toMatchObject({
      code: "invalid_content",
    });
  });

  it("counts all written ZIP bytes including the closing records", async () => {
    const completeArchive = await createArchive([TEXT_FILE]);
    const exactLimit = completeArchive.length;
    const outputLimit = jest.replaceProperty(
      fileLimits,
      "MAX_FILE_BYTES",
      exactLimit,
    );

    await expect(createArchive([TEXT_FILE])).resolves.toHaveLength(exactLimit);

    outputLimit.replaceValue(exactLimit - 1);
    await expect(createArchive([TEXT_FILE])).rejects.toMatchObject({
      code: "limit_exceeded",
    });
  });
});
