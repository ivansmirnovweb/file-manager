import {
  Uint8ArrayReader,
  ZipReader,
  ZipWriter,
  WARNING_MALFORMED_EXTRA_FIELD,
  type Entry,
  type FileEntry,
} from "@zip.js/zip.js";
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

type ReadableEntry = Entry & Pick<FileEntry, "getData">;
type PathKind = "file" | "directory" | "implicit-directory";

const ZIP_END_SIGNATURE = 101010256;
const ZIP_END_BYTES = 22;
const ZIP64_LOCATOR_SIGNATURE = 117853008;
const ZIP64_LOCATOR_BYTES = 20;
const ZIP64_EXTRA_FIELD = 1;
const UINT16_MAX = 65535;
const UINT32_MAX = 4294967295;

const STORE = 0;
const DEFLATE = 8;
const DATA_DESCRIPTOR_FLAG = 8;
const UTF8_FLAG = 2048;
const UNIX_PERMISSIONS_RANGE = 0o10000;
const UNIX_DIRECTORY = 0o40000;
const UNIX_FILE = 0o100000;

// Уровень сжатия может сочетаться с дескриптором данных и флагом UTF-8.
const ALLOWED_FLAGS = new Set(
  [
    0,
    DATA_DESCRIPTOR_FLAG,
    UTF8_FLAG,
    DATA_DESCRIPTOR_FLAG + UTF8_FLAG,
  ].flatMap((flags) => [0, 2, 4, 6].map((level) => flags + level)),
);

// Распаковывает записи по одной и проверяет общий объём данных.
export const extractArchive = async (
  bytes: Buffer,
): Promise<ArchiveEntry[]> => {
  if (bytes.length > MAX_FILE_BYTES || bytes.length < ZIP_END_BYTES)
    throw invalidArchive();

  assertNotZip64(bytes);
  const archive = new ZipReader(new Uint8ArrayReader(bytes), {
    // Имя проверяем по исходным байтам центрального каталога.
    filenameValidation: "tolerant",
    // Локальный заголовок может отличаться от центрального каталога.
    checkLocalDirectory: false,
    useWebWorkers: false,
  });
  const entries: ArchiveEntry[] = [];
  const paths = new Map<string, PathKind>();
  let declaredTotal = 0;
  let bytesRead = 0;

  try {
    for await (const entry of archive.getEntriesGenerator()) {
      const { path, directory, parts } = parseEntryMetadata(entry);
      registerEntryPath(paths, path, parts, directory);
      declaredTotal += entry.uncompressedSize;
      if (declaredTotal > MAX_ARCHIVE_BYTES) throw invalidArchive();

      assertReadableEntry(entry);
      const content = await readEntryContent(
        entry,
        MAX_ARCHIVE_BYTES - bytesRead,
      );
      bytesRead += content.length;
      entries.push({ path, directory, content });
    }
    if (
      archive.warnings?.some(
        ({ reason }) => reason === WARNING_MALFORMED_EXTRA_FIELD,
      )
    )
      throw invalidArchive();
    return entries;
  } catch (error) {
    if (error instanceof FileOperationError) throw error;
    throw invalidArchive();
  } finally {
    await archive.close();
  }
};

// Создаёт ZIP, контролируя размер выходного потока до конца записи.
export const createArchive = async (
  entries: ArchiveEntry[],
): Promise<Uint8Array> => {
  const total = entries.reduce((sum, entry) => sum + entry.content.length, 0);
  if (entries.length > MAX_ENTRIES || total > MAX_ARCHIVE_BYTES)
    throw new FileOperationError(
      "limit_exceeded",
      "Слишком много данных для ZIP",
    );

  const outputLimitError = new FileOperationError(
    "limit_exceeded",
    "Получившийся ZIP превышает 10 МиБ",
  );
  const output = collectBytes(MAX_FILE_BYTES, outputLimitError);
  const { writable, signal } = output;
  const archive = new ZipWriter(writable, {
    zip64: false,
    level: 6,
    useWebWorkers: false,
    bufferedWrite: false,
  });

  try {
    for (const { path, directory, content } of entries) {
      validatePath(path);
      if (directory && content.length !== 0) throw invalidArchive();

      const name = directory ? path + "/" : path;
      const source = directory ? undefined : new Uint8ArrayReader(content);
      await archive.add(name, source, { directory, signal });
      signal.throwIfAborted();
    }

    await archive.close();
    return output.bytes();
  } catch (error) {
    await writable.abort(error).catch(() => undefined);
    signal.throwIfAborted();
    throw error;
  }
};

// Преобразует ошибку формата в доменную ошибку распаковки.
const invalidArchive = () =>
  new FileOperationError(
    "invalid_content",
    "Повреждённый, небезопасный или неподдерживаемый ZIP",
  );

// Проверяет каждый сегмент пути по правилам имён файлов приложения.
const validatePath = (path: string) => {
  const parts = path.split("/");
  if (
    parts.length > MAX_DEPTH ||
    parts.some((part) => !fileNameSchema.safeParse(part).success)
  )
    throw invalidArchive();
  return parts;
};

// Проверяет ZIP64 на уровне архива: ZipReader показывает признак только у записей.
const assertNotZip64 = (bytes: Buffer) => {
  const firstPossibleEnd = Math.max(
    0,
    bytes.length - ZIP_END_BYTES - UINT16_MAX,
  );
  for (let end = bytes.length - ZIP_END_BYTES; end >= firstPossibleEnd; end--) {
    if (
      bytes.readUInt32LE(end) !== ZIP_END_SIGNATURE ||
      end + ZIP_END_BYTES + bytes.readUInt16LE(end + 20) !== bytes.length
    )
      continue;

    const locator = end - ZIP64_LOCATOR_BYTES;
    if (
      bytes.readUInt16LE(end + 8) === UINT16_MAX ||
      bytes.readUInt16LE(end + 10) === UINT16_MAX ||
      bytes.readUInt32LE(end + 12) === UINT32_MAX ||
      bytes.readUInt32LE(end + 16) === UINT32_MAX ||
      (locator >= 0 && bytes.readUInt32LE(locator) === ZIP64_LOCATOR_SIGNATURE)
    )
      throw invalidArchive();
    return;
  }
  throw invalidArchive();
};

// Разбирает исходное имя и проверяет заявленные тип, метод и размеры записи.
const parseEntryMetadata = (entry: Entry) => {
  const {
    rawBitFlag,
    rawFilename,
    compressionMethod,
    uncompressedSize,
    compressedSize,
  } = entry;
  if (
    rawBitFlag === undefined ||
    !ALLOWED_FLAGS.has(rawBitFlag) ||
    entry.encrypted ||
    (compressionMethod !== STORE && compressionMethod !== DEFLATE) ||
    uncompressedSize > MAX_FILE_BYTES ||
    compressedSize > MAX_FILE_BYTES ||
    entry.zip64 ||
    entry.extraField?.has(ZIP64_EXTRA_FIELD)
  )
    throw invalidArchive();

  if (
    !entry.bitFlag?.languageEncodingFlag &&
    rawFilename.some((byte) => byte > 127)
  )
    throw invalidArchive();

  const name = new TextDecoder("utf-8", { fatal: true }).decode(rawFilename);
  const directory = name.endsWith("/");
  const path = directory ? name.slice(0, -1) : name;
  const parts = validatePath(path);
  const unixMode = entry.unixExternalUpper ?? 0;
  const expectedMode = directory ? UNIX_DIRECTORY : UNIX_FILE;
  const validUnixType =
    unixMode < UNIX_PERMISSIONS_RANGE ||
    (unixMode >= expectedMode &&
      unixMode < expectedMode + UNIX_PERMISSIONS_RANGE);

  if (
    !validUnixType ||
    (!directory && entry.msdosAttributes?.directory) ||
    (directory && uncompressedSize !== 0) ||
    (compressionMethod === STORE && compressedSize !== uncompressedSize)
  )
    throw invalidArchive();

  return { path, directory, parts };
};

// Учитывает неявные папки и обнаруживает конфликты независимо от порядка записей.
const registerEntryPath = (
  paths: Map<string, PathKind>,
  path: string,
  parts: string[],
  directory: boolean,
) => {
  let parent = "";

  for (const part of parts.slice(0, -1)) {
    parent = parent ? parent + "/" + part : part;
    const kind = paths.get(parent);
    if (kind === "file") throw invalidArchive();
    if (!kind) paths.set(parent, "implicit-directory");
  }

  const existingKind = paths.get(path);
  if (existingKind && !(existingKind === "implicit-directory" && directory))
    throw invalidArchive();

  paths.set(path, directory ? "directory" : "file");
  if (paths.size > MAX_ENTRIES) throw invalidArchive();
};

// В zip.js 2.25 метод getData есть и у каталогов, хотя тип его не объявляет.
function assertReadableEntry(entry: Entry): asserts entry is ReadableEntry {
  if (!("getData" in entry) || typeof entry.getData !== "function")
    throw invalidArchive();
}

// Проверяет локальные метаданные перед распаковкой и сверяет фактический размер.
const readEntryContent = async (
  entry: ReadableEntry,
  remainingBytes: number,
) => {
  const output = collectBytes(
    Math.min(entry.uncompressedSize, remainingBytes),
    invalidArchive(),
  );

  await entry.getData(
    {
      writable: output.writable,
      // ZipReader вызывает init после разбора локального заголовка, до чтения байтов.
      init() {
        const local = entry.localDirectory;
        if (
          !local ||
          local.extraField?.has(ZIP64_EXTRA_FIELD) ||
          entry.warnings?.some(
            ({ reason }) => reason === WARNING_MALFORMED_EXTRA_FIELD,
          )
        )
          throw invalidArchive();
      },
    },
    { signal: output.signal, checkCrc32: true, preventClose: true },
  );

  const content = output.bytes();
  if (content.length !== entry.uncompressedSize) throw invalidArchive();
  return content;
};

// Собирает байты в пределах лимита и останавливает обработку при его превышении.
const collectBytes = (maximum: number, limitError: FileOperationError) => {
  const controller = new AbortController();
  const chunks: Uint8Array[] = [];
  let bytesWritten = 0;
  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      if (bytesWritten + chunk.length > maximum) {
        controller.abort(limitError);
        throw limitError;
      }
      chunks.push(chunk);
      bytesWritten += chunk.length;
    },
  });

  return {
    writable,
    signal: controller.signal,
    bytes() {
      controller.signal.throwIfAborted();
      return Buffer.concat(chunks, bytesWritten);
    },
  };
};
