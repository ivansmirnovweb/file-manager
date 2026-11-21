import { crc32 } from "node:zlib";
import { fromBufferPromise, parseExtraFields } from "yauzl";
import { Zip, ZipDeflate } from "fflate";
import {
  fileNameSchema,
  MAX_ARCHIVE_BYTES,
  MAX_DEPTH,
  MAX_ENTRIES,
  MAX_FILE_BYTES,
} from "#shared/schemas/files";
import { FileOperationError } from "../../files.errors";

export type ArchiveEntry = {
  path: string;
  directory: boolean;
  content: Uint8Array;
};
const invalid = () =>
  new FileOperationError(
    "invalid_content",
    "Повреждённый, небезопасный или неподдерживаемый ZIP",
  );
const validatePath = (path: string, directory: boolean) => {
  const clean = directory ? path.slice(0, -1) : path;
  const parts = clean.split("/");
  if (
    parts.length > MAX_DEPTH ||
    parts.some((part) => !fileNameSchema.safeParse(part).success)
  )
    throw invalid();
  return clean;
};
const ZIP_END_SIGNATURE = 101010256; // 0x06054b50
const ZIP64_LOCATOR_SIGNATURE = 117853008; // 0x07064b50
const UINT16_MAX = 65535;
const UINT32_MAX = 4294967295;
// yauzl supports ZIP64; this application deliberately does not.
const rejectZip64 = (bytes: Buffer) => {
  for (
    let end = bytes.length - 22;
    end >= Math.max(0, bytes.length - 65557);
    end--
  ) {
    if (
      bytes.readUInt32LE(end) !== ZIP_END_SIGNATURE ||
      end + 22 + bytes.readUInt16LE(end + 20) !== bytes.length
    )
      continue;
    if (
      bytes.readUInt16LE(end + 8) === UINT16_MAX ||
      bytes.readUInt16LE(end + 10) === UINT16_MAX ||
      bytes.readUInt32LE(end + 12) === UINT32_MAX ||
      bytes.readUInt32LE(end + 16) === UINT32_MAX ||
      (end >= 20 && bytes.readUInt32LE(end - 20) === ZIP64_LOCATOR_SIGNATURE)
    )
      throw invalid();
    return;
  }
  throw invalid();
};

export const extractArchive = async (
  bytes: Buffer,
): Promise<ArchiveEntry[]> => {
  try {
    if (bytes.length > MAX_FILE_BYTES || bytes.length < 22) throw invalid();
    rejectZip64(bytes);
    const archive = await fromBufferPromise(bytes, {
      decodeStrings: false,
      validateEntrySizes: true,
    });
    try {
      if (archive.entryCount > MAX_ENTRIES) throw invalid();
      const entries: ArchiveEntry[] = [];
      const seen = new Map<string, boolean>();
      const paths = new Set<string>();
      let total = 0;
      let actualTotal = 0;
      for await (const entry of archive.eachEntry()) {
        if (
          entries.length >= MAX_ENTRIES ||
          entry.generalPurposeBitFlag & ~2062 ||
          ![0, 8].includes(entry.compressionMethod) ||
          entry.uncompressedSize > MAX_FILE_BYTES ||
          entry.compressedSize > MAX_FILE_BYTES ||
          entry.extraFields.some((field) => field.id === 1) ||
          !Buffer.isBuffer(entry.fileName)
        )
          throw invalid();
        const name = entry.fileName;
        if (
          !(entry.generalPurposeBitFlag & 2048) &&
          name.some((value) => value > 127)
        )
          throw invalid();
        const path = new TextDecoder("utf-8", { fatal: true }).decode(name);
        const directory = path.endsWith("/");
        const clean = validatePath(path, directory);
        const unixType = (entry.externalFileAttributes >>> 16) & 0o170000;
        if (
          (unixType !== 0 && unixType !== (directory ? 0x4000 : 0x8000)) ||
          ((entry.externalFileAttributes & 16) !== 0 && !directory) ||
          seen.has(clean) ||
          (directory && entry.uncompressedSize !== 0)
        )
          throw invalid();
        seen.set(clean, directory);
        const parts = clean.split("/");
        for (let index = 1; index <= parts.length; index++)
          paths.add(parts.slice(0, index).join("/"));
        if (paths.size > MAX_ENTRIES) throw invalid();
        total += entry.uncompressedSize;
        if (total > MAX_ARCHIVE_BYTES) throw invalid();
        const { extraField } = await archive.readLocalFileHeaderPromise(entry);
        if (parseExtraFields(extraField).some((field) => field.id === 1))
          throw invalid();
        const stream = await archive.openReadStreamPromise(entry);
        const chunks: Buffer[] = [];
        let size = 0;
        let checksum = 0;
        try {
          for await (const chunk of stream) {
            if (!Buffer.isBuffer(chunk)) throw invalid();
            size += chunk.length;
            actualTotal += chunk.length;
            if (
              size > entry.uncompressedSize ||
              size > MAX_FILE_BYTES ||
              actualTotal > MAX_ARCHIVE_BYTES
            )
              throw invalid();
            checksum = crc32(chunk, checksum);
            chunks.push(chunk);
          }
        } finally {
          stream.destroy();
        }
        if (size !== entry.uncompressedSize || checksum !== entry.crc32)
          throw invalid();
        entries.push({
          path: clean,
          directory,
          content: Buffer.concat(chunks, size),
        });
      }
      for (const path of seen.keys()) {
        const parts = path.split("/");
        for (let index = 1; index < parts.length; index++)
          if (seen.get(parts.slice(0, index).join("/")) === false)
            throw invalid();
      }
      return entries;
    } finally {
      archive.close();
    }
  } catch (error) {
    if (error instanceof FileOperationError) throw error;
    throw invalid();
  }
};

export const createArchive = async (
  entries: ArchiveEntry[],
): Promise<Uint8Array> => {
  if (
    entries.length > MAX_ENTRIES ||
    entries.reduce((sum, entry) => sum + entry.content.length, 0) >
      MAX_ARCHIVE_BYTES
  )
    throw new FileOperationError(
      "limit_exceeded",
      "Слишком много данных для ZIP",
    );
  const chunks: Uint8Array[] = [];
  let size = 0;
  let failure: Error | undefined;
  let finished = false;
  const archive = new Zip((error, chunk, final) => {
    if (error) {
      failure = error;
      return;
    }
    size += chunk.length;
    if (size > MAX_FILE_BYTES) {
      failure = new FileOperationError(
        "limit_exceeded",
        "Получившийся ZIP превышает 10 МиБ",
      );
      return;
    }
    chunks.push(chunk);
    finished = final;
  });
  try {
    for (const entry of entries) {
      const path = entry.path + (entry.directory ? "/" : "");
      validatePath(path, entry.directory);
      // Explicit stream entries preserve even names such as __proto__.
      const stream = new ZipDeflate(path, { level: 6 });
      archive.add(stream);
      for (let offset = 0; offset < entry.content.length; offset += 65536) {
        stream.push(entry.content.subarray(offset, offset + 65536), false);
        if (failure) throw failure;
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
      stream.push(new Uint8Array(), true);
      if (failure) throw failure;
    }
    archive.end();
    if (failure) throw failure;
    if (!finished) throw new Error("Incomplete ZIP output");
    return Buffer.concat(chunks, size);
  } finally {
    archive.terminate();
  }
};
