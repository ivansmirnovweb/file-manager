import { XMLParser, XMLValidator } from "fast-xml-parser";
import { MAX_TEXT_BYTES } from "#shared/schemas/files";
import { FileOperationError } from "../../files.errors";

const assertXmlDepth = (text: string) => {
  let offset = 0;
  let depth = 0;
  while (offset < text.length) {
    if (text[offset] !== "<") {
      offset++;
      continue;
    }
    const special = text.startsWith("<!--", offset)
      ? { prefix: 4, suffix: "-->" }
      : text.startsWith("<![CDATA[", offset)
        ? { prefix: 9, suffix: "]]>" }
        : text.startsWith("<?", offset)
          ? { prefix: 2, suffix: "?>" }
          : undefined;
    if (special) {
      const end = text.indexOf(special.suffix, offset + special.prefix);
      if (end < 0) throw new Error("Unterminated XML token");
      offset = end + special.suffix.length;
      continue;
    }
    if (text[offset + 1] === "!")
      throw new Error("XML declarations are forbidden");
    const closing = text[offset + 1] === "/";
    let quote: string | undefined;
    let end = offset + 1;
    for (; end < text.length; end++) {
      const character = text[end];
      if (quote) {
        if (character === quote) quote = undefined;
        continue;
      }
      if (character === '"' || character === "'") {
        quote = character;
        continue;
      }
      if (character === "<") throw new Error("Malformed XML tag");
      if (character === ">") break;
    }
    if (end === text.length) throw new Error("Unterminated XML tag");
    if (closing) depth--;
    else {
      if (depth + 1 > 64) throw new Error("depth");
      if (text[end - 1] !== "/") depth++;
    }
    offset = end + 1;
  }
};

export const validateText = (name: string, bytes: Uint8Array): string => {
  if (bytes.byteLength > MAX_TEXT_BYTES)
    throw new FileOperationError(
      "limit_exceeded",
      "Создание и просмотр поддерживают файлы до 1 МиБ",
    );
  const extension = name.split(".").at(-1)?.toLowerCase();
  if (!["txt", "json", "xml"].includes(extension ?? ""))
    throw new FileOperationError(
      "unsupported_format",
      "Просмотр поддерживает TXT, JSON и XML",
    );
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
  if (extension === "txt") return text;
  try {
    let value: unknown;
    if (extension === "json") {
      let depth = 0;
      let quoted = false;
      let escaped = false;
      for (const character of text) {
        if (quoted) {
          if (escaped) escaped = false;
          else if (character === "\\") escaped = true;
          else if (character === '"') quoted = false;
        } else if (character === '"') quoted = true;
        else if (character === "{" || character === "[") {
          if (++depth > 64) throw new Error("depth");
        } else if (character === "}" || character === "]") depth--;
      }
      value = JSON.parse(text);
    } else {
      assertXmlDepth(text);
      if (XMLValidator.validate(text) !== true) throw new Error("XML");
      value = new XMLParser({
        processEntities: false,
        ignoreAttributes: false,
      }).parse(text);
    }
    const stack = [{ value, depth: 0 }];
    while (stack.length) {
      const current = stack.pop();
      if (
        !current ||
        current.value === null ||
        typeof current.value !== "object"
      )
        continue;
      if (current.depth > 64) throw new Error("depth");
      for (const child of Object.values(current.value))
        stack.push({ value: child, depth: current.depth + 1 });
    }
  } catch {
    throw new FileOperationError(
      "invalid_content",
      "Некорректный JSON/XML или вложенность превышает 64 уровня",
    );
  }
  return text;
};
