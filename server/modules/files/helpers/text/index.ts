import { XMLParser } from "fast-xml-parser";
import { MAX_TEXT_BYTES } from "#shared/schemas/files";
import { FileOperationError } from "../../files.errors";

// Skip harmless tokens before rejecting DTD/other declarations.
const assertNoXmlDeclarations = (text: string) => {
  let offset = 0;
  while (offset < text.length) {
    const start = text.indexOf("<", offset);
    if (start < 0) return;
    const suffix = text.startsWith("<!--", start)
      ? "-->"
      : text.startsWith("<![CDATA[", start)
        ? "]]>"
        : text.startsWith("<?", start)
          ? "?>"
          : undefined;
    if (suffix) {
      const end = text.indexOf(suffix, start + 2);
      if (end < 0) throw new Error("Unterminated XML token");
      offset = end + suffix.length;
    } else {
      if (text.startsWith("<!", start))
        throw new Error("XML declarations are forbidden");
      offset = start + 1;
    }
  }
};
const validateXml = (text: string) => {
  assertNoXmlDeclarations(text);
  const nodes: unknown = new XMLParser({
    processEntities: false,
    preserveOrder: true,
    ignoreAttributes: true,
    ignoreDeclaration: true,
    ignorePiTags: true,
    maxNestedTags: 63,
  }).parse(text, true);
  const stack = [{ nodes, depth: 0 }];
  while (stack.length) {
    const current = stack.pop();
    if (!current || !Array.isArray(current.nodes)) continue;
    for (const node of current.nodes) {
      if (!node || typeof node !== "object") continue;
      for (const [tag, children] of Object.entries(node)) {
        if (tag === "#text" || tag === ":@" || tag.startsWith("?")) continue;
        if (current.depth + 1 > 64) throw new Error("depth");
        stack.push({ nodes: children, depth: current.depth + 1 });
      }
    }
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
      JSON.parse(text);
    } else {
      validateXml(text);
    }
  } catch {
    throw new FileOperationError(
      "invalid_content",
      "Некорректный JSON/XML или вложенность превышает 64 уровня",
    );
  }
  return text;
};
