import { XMLParser } from "fast-xml-parser";
import { SyntaxValidator } from "fast-xml-validator";
import {
  getTextFileFormat,
  MAX_TEXT_BYTES,
  MAX_TEXT_DEPTH,
} from "#shared/schemas/files";
import { FileOperationError } from "../../files.errors";

const XML_SECTIONS = [
  { opening: "<!--", closing: "-->" },
  { opening: "<![CDATA[", closing: "]]>" },
  { opening: "<?", closing: "?>" },
];

// Проверяет глубину вложенности JSON перед проверкой синтаксиса.
const validateJson = (text: string) => {
  let depth = 0;
  let inString = false;

  // Скобки внутри строк не влияют на вложенность.
  for (let index = 0; index < text.length; index++) {
    const character = text[index];
    if (character === '"') {
      inString = !inString;
      continue;
    }
    if (inString) {
      if (character === "\\") index++;
      continue;
    }
    if (character === "{" || character === "[") depth++;
    if (character === "}" || character === "]") depth--;

    if (depth > MAX_TEXT_DEPTH) throw new Error("JSON depth limit exceeded");
  }

  JSON.parse(text);
};

// Отклоняет DTD и другие объявления, начинающиеся с <!.
// Комментарии, CDATA и инструкции обработки пропускает целиком.
const assertNoXmlDtd = (text: string) => {
  let offset = 0;

  while (offset < text.length) {
    const start = text.indexOf("<", offset);
    if (start === -1) return;

    const section = XML_SECTIONS.find(({ opening }) =>
      text.startsWith(opening, start),
    );
    if (section) {
      const end = text.indexOf(section.closing, start + section.opening.length);
      if (end === -1) throw new Error("Unterminated XML section");
      offset = end + section.closing.length;
      continue;
    }

    if (text.startsWith("<!", start)) throw new Error("XML DTD is forbidden");
    offset = start + 1;
  }
};

// Проверяет запрет DTD, синтаксис и вложенность XML при отключённой обработке сущностей.
const validateXml = (text: string) => {
  assertNoXmlDtd(text);
  SyntaxValidator.validate(text);
  const parser = new XMLParser({
    processEntities: false,
    preserveOrder: true,
    ignoreAttributes: true,
    ignoreDeclaration: true,
    ignorePiTags: true,
    maxNestedTags: MAX_TEXT_DEPTH - 1,
    jPath: false,
    // Дополнительно проверяем глубину самозакрывающихся тегов.
    updateTag(tagName, path) {
      if (typeof path === "string" || path.getDepth() > MAX_TEXT_DEPTH)
        throw new Error("XML depth limit exceeded");
      return tagName;
    },
  });
  parser.parse(text);
};

// Определяет формат по расширению файла и отклоняет неподдерживаемые форматы.
const requireTextFileFormat = (name: string) => {
  const format = getTextFileFormat(name);
  if (format !== undefined) return format;

  throw new FileOperationError(
    "unsupported_format",
    "Просмотр поддерживает TXT, JSON и XML",
  );
};

// Декодирует UTF-8 и отклоняет некорректные байты и нулевые символы.
const decodeText = (bytes: Uint8Array): string => {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new FileOperationError(
      "invalid_content",
      "Файл должен содержать корректный UTF-8",
    );
  }
  if (text.includes("\0"))
    throw new FileOperationError(
      "invalid_content",
      "Файл содержит двоичные данные",
    );
  return text;
};

// Проверяет лимит по метаданным или по фактически полученным байтам.
export const assertTextSize = (size: number) => {
  if (size > MAX_TEXT_BYTES) {
    throw new FileOperationError(
      "limit_exceeded",
      "Создание и просмотр поддерживают файлы до 1 МиБ",
    );
  }
};

// Проверяет размер, формат и содержимое файла, затем возвращает декодированный текст.
export const validateText = (name: string, bytes: Uint8Array): string => {
  assertTextSize(bytes.byteLength);

  const format = requireTextFileFormat(name);
  const text = decodeText(bytes);

  if (format === "txt") return text;

  try {
    if (format === "json") validateJson(text);
    else if (format === "xml") validateXml(text);
  } catch {
    throw new FileOperationError(
      "invalid_content",
      `Некорректный JSON/XML или вложенность превышает ${MAX_TEXT_DEPTH} уровня`,
    );
  }

  return text;
};
