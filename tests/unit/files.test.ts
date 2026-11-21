import {
  createFileSchema,
  fileNameSchema,
  MAX_TEXT_BYTES,
} from "../../shared/schemas/files";
import { validateText } from "../../server/modules/files/helpers/validateText";

describe("file names and creation", () => {
  test.each([
    "../secret",
    "a/b",
    "a\\b",
    ".",
    "..",
    "CON.txt",
    "a\0.txt",
    "a. ",
  ])("rejects unsafe name %j", (name) =>
    expect(fileNameSchema.safeParse(name).success).toBe(false),
  );

  test("accepts a Unicode name and enforces the byte limit", () => {
    expect(fileNameSchema.safeParse("Отчёт.txt").success).toBe(true);
    expect(fileNameSchema.safeParse("я".repeat(128)).success).toBe(false);
  });

  test("requires the extension to match the declared format", () => {
    expect(
      createFileSchema.safeParse({
        kind: "json",
        name: "data.txt",
        content: "{}",
      }).success,
    ).toBe(false);
    expect(
      createFileSchema.safeParse({
        kind: "json",
        name: "data.JSON",
        content: "{}",
      }).success,
    ).toBe(true);
  });

  test("counts UTF-8 bytes in text creation limits", () => {
    expect(
      createFileSchema.safeParse({
        kind: "txt",
        name: "data.txt",
        content: "я".repeat(MAX_TEXT_BYTES / 2 + 1),
      }).success,
    ).toBe(false);
  });
});

describe("text content validation", () => {
  test.each([
    ["note.txt", "Привет"],
    ["data.json", '{"value":1}'],
    ["data.xml", "<root><value>1</value></root>"],
  ])("accepts valid %s", (name, content) => {
    expect(validateText(name, new TextEncoder().encode(content))).toBe(content);
  });

  test.each([
    ["data.json", "{"],
    ["data.xml", "<root>"],
    [
      "data.xml",
      '<!DOCTYPE root [<!ENTITY x SYSTEM "file:///etc/passwd">]><root>&x;</root>',
    ],
    ["data.json", "[".repeat(65) + "0" + "]".repeat(65)],
    ["data.xml", "<a>".repeat(65) + "</a>".repeat(65)],
    ["note.txt", "hello\0world"],
    ["file.exe", "hello"],
  ])("rejects unsafe or invalid content in %s", (name, content) => {
    expect(() =>
      validateText(name, new TextEncoder().encode(content)),
    ).toThrow();
  });

  test("rejects invalid UTF-8 and oversized content", () => {
    expect(() => validateText("note.txt", new Uint8Array([255]))).toThrow();
    expect(() =>
      validateText("note.txt", new Uint8Array(MAX_TEXT_BYTES + 1)),
    ).toThrow();
  });
});
