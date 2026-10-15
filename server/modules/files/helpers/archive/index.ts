import { inflateRaw } from "node:zlib";
import { promisify } from "node:util";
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
const inflate = promisify(inflateRaw);
const invalid = () =>
  new FileOperationError(
    "invalid_content",
    "Повреждённый, небезопасный или неподдерживаемый ZIP",
  );
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++)
    value = value & 1 ? 3988292384 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
const crc32 = (bytes: Uint8Array): number => {
  let crc = 4294967295;
  for (const byte of bytes)
    crc = (crcTable[(crc ^ byte) & 255] ?? 0) ^ (crc >>> 8);
  return (crc ^ 4294967295) >>> 0;
};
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
const validateExtra = (bytes: Buffer) => {
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length) throw invalid();
    const tag = bytes.readUInt16LE(offset);
    const length = bytes.readUInt16LE(offset + 2);
    if (tag === 1 || offset + 4 + length > bytes.length) throw invalid();
    offset += 4 + length;
  }
};

export const extractArchive = async (
  bytes: Buffer,
): Promise<ArchiveEntry[]> => {
  try {
    if (bytes.length > MAX_FILE_BYTES || bytes.length < 22) throw invalid();
    let end = -1;
    for (
      let offset = bytes.length - 22;
      offset >= Math.max(0, bytes.length - 65557);
      offset--
    ) {
      if (
        bytes.readUInt32LE(offset) === 101010256 &&
        offset + 22 + bytes.readUInt16LE(offset + 20) === bytes.length
      ) {
        end = offset;
        break;
      }
    }
    if (
      end < 0 ||
      bytes.readUInt16LE(end + 4) !== 0 ||
      bytes.readUInt16LE(end + 6) !== 0
    )
      throw invalid();
    const count = bytes.readUInt16LE(end + 10);
    const centralSize = bytes.readUInt32LE(end + 12);
    const centralStart = bytes.readUInt32LE(end + 16);
    if (
      count > MAX_ENTRIES ||
      count !== bytes.readUInt16LE(end + 8) ||
      centralStart + centralSize !== end
    )
      throw invalid();
    const entries: ArchiveEntry[] = [];
    const seen = new Map<string, boolean>();
    const ranges: { start: number; end: number }[] = [];
    let position = centralStart;
    let total = 0;
    for (let index = 0; index < count; index++) {
      if (position + 46 > end || bytes.readUInt32LE(position) !== 33639248)
        throw invalid();
      const flags = bytes.readUInt16LE(position + 8);
      const method = bytes.readUInt16LE(position + 10);
      const crc = bytes.readUInt32LE(position + 16);
      const compressed = bytes.readUInt32LE(position + 20);
      const size = bytes.readUInt32LE(position + 24);
      const nameLength = bytes.readUInt16LE(position + 28);
      const extraLength = bytes.readUInt16LE(position + 30);
      const commentLength = bytes.readUInt16LE(position + 32);
      const attributes = bytes.readUInt32LE(position + 38);
      const local = bytes.readUInt32LE(position + 42);
      const next = position + 46 + nameLength + extraLength + commentLength;
      if (
        next > end ||
        bytes.readUInt16LE(position + 34) !== 0 ||
        flags & ~2062 ||
        ![0, 8].includes(method) ||
        size > MAX_FILE_BYTES ||
        compressed > MAX_FILE_BYTES
      )
        throw invalid();
      const nameBytes = bytes.subarray(
        position + 46,
        position + 46 + nameLength,
      );
      if (!(flags & 2048) && nameBytes.some((value) => value > 127))
        throw invalid();
      const path = new TextDecoder("utf-8", { fatal: true }).decode(nameBytes);
      const directory = path.endsWith("/");
      const clean = validatePath(path, directory);
      const unixType = (attributes >>> 16) & 61440;
      if (
        (unixType !== 0 && unixType !== (directory ? 16384 : 32768)) ||
        ((attributes & 16) !== 0 && !directory) ||
        seen.has(clean)
      )
        throw invalid();
      seen.set(clean, directory);
      validateExtra(
        bytes.subarray(
          position + 46 + nameLength,
          position + 46 + nameLength + extraLength,
        ),
      );
      if (
        local + 30 > centralStart ||
        bytes.readUInt32LE(local) !== 67324752 ||
        bytes.readUInt16LE(local + 6) !== flags ||
        bytes.readUInt16LE(local + 8) !== method
      )
        throw invalid();
      const localNameLength = bytes.readUInt16LE(local + 26);
      const localExtraLength = bytes.readUInt16LE(local + 28);
      const start = local + 30 + localNameLength + localExtraLength;
      if (
        start + compressed > centralStart ||
        !bytes
          .subarray(local + 30, local + 30 + localNameLength)
          .equals(nameBytes)
      )
        throw invalid();
      validateExtra(bytes.subarray(local + 30 + localNameLength, start));
      let rangeEnd = start + compressed;
      if (flags & 8) {
        if (bytes.readUInt32LE(rangeEnd) === 134695760) rangeEnd += 4;
        if (
          rangeEnd + 12 > centralStart ||
          bytes.readUInt32LE(rangeEnd) !== crc ||
          bytes.readUInt32LE(rangeEnd + 4) !== compressed ||
          bytes.readUInt32LE(rangeEnd + 8) !== size
        )
          throw invalid();
        rangeEnd += 12;
      } else if (
        bytes.readUInt32LE(local + 14) !== crc ||
        bytes.readUInt32LE(local + 18) !== compressed ||
        bytes.readUInt32LE(local + 22) !== size
      )
        throw invalid();
      ranges.push({ start: local, end: rangeEnd });
      total += size;
      if (total > MAX_ARCHIVE_BYTES || (directory && size !== 0))
        throw invalid();
      const input = bytes.subarray(start, start + compressed);
      const content =
        method === 0
          ? input
          : await inflate(input, { maxOutputLength: Math.max(1, size) });
      if (content.length !== size || crc32(content) !== crc) throw invalid();
      entries.push({ path: clean, directory, content });
      position = next;
    }
    if (position !== end) throw invalid();
    ranges.sort((a, b) => a.start - b.start);
    let boundary = 0;
    for (const range of ranges) {
      if (range.start !== boundary) throw invalid();
      boundary = range.end;
    }
    if (boundary !== centralStart) throw invalid();
    for (const [path] of seen) {
      const parts = path.split("/");
      for (let index = 1; index < parts.length; index++)
        if (seen.get(parts.slice(0, index).join("/")) === false)
          throw invalid();
    }
    return entries;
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
