import { MAX_TEXT_BYTES } from "#shared/schemas/files";
import { validateText } from ".";

describe("validateText", () => {
  it.each([
    ["notes.txt", "Привет!\n"],
    ["notes.JSON", ' { "message": "Привет!" }\n'],
    [
      "notes.xml",
      '<?xml version="1.0"?>\n<note><!-- comment --><![CDATA[<текст>]]></note>\n',
    ],
    [
      "notes.xml",
      "<note><!-- <!DOCTYPE note> --><![CDATA[<!DOCTYPE note>]]><?sample <!DOCTYPE note>?></note>",
    ],
  ])("returns the decoded source of %s", (name, text) => {
    expect(validateText(name, Buffer.from(text))).toBe(text);
  });

  it("ignores bracket characters inside JSON strings", () => {
    const text = JSON.stringify({ message: '"\\' + "[".repeat(65) });

    expect(validateText("notes.json", Buffer.from(text))).toBe(text);
  });

  it("accepts 64 levels of JSON nesting and rejects 65", () => {
    const nestedJson = (depth: number) =>
      Buffer.from("[".repeat(depth) + "0" + "]".repeat(depth));

    expect(validateText("notes.json", nestedJson(64))).toBe(
      nestedJson(64).toString(),
    );
    expect(() => validateText("notes.json", nestedJson(65))).toThrow(
      expect.objectContaining({ code: "invalid_content" }),
    );
  });

  it.each(["<note.item></note.item>", "<note.item/>"])(
    "enforces the XML depth limit with %s as the innermost element",
    (leaf) => {
      const nestedXml = (depth: number) =>
        "<note.item>".repeat(depth - 1) +
        leaf +
        "</note.item>".repeat(depth - 1);
      const valid = nestedXml(64);

      expect(validateText("notes.xml", Buffer.from(valid))).toBe(valid);
      expect(() =>
        validateText("notes.xml", Buffer.from(nestedXml(65))),
      ).toThrow(expect.objectContaining({ code: "invalid_content" }));
    },
  );

  it.each([
    ["notes.json", '{"message":}'],
    ["notes.xml", "<note></entry>"],
    ["notes.xml", "<!DOCTYPE note><note/>"],
    ["notes.xml", "<!-- comment --><!DOCTYPE note><note/>"],
    ["notes.txt", "embedded\0null"],
  ])("rejects invalid content in %s", (name, text) => {
    expect(() => validateText(name, Buffer.from(text))).toThrow(
      expect.objectContaining({ code: "invalid_content" }),
    );
  });

  it("rejects invalid UTF-8", () => {
    expect(() => validateText("notes.txt", Uint8Array.of(255))).toThrow(
      expect.objectContaining({ code: "invalid_content" }),
    );
  });

  it.each(["notes.yaml", "xml"])(
    "rejects %s even with valid XML content",
    (name) => {
      expect(() => validateText(name, Buffer.from("<note/>"))).toThrow(
        expect.objectContaining({ code: "unsupported_format" }),
      );
    },
  );

  it("rejects text above the byte limit", () => {
    const text = "я".repeat(MAX_TEXT_BYTES / 2 + 1);

    expect(() => validateText("notes.txt", Buffer.from(text))).toThrow(
      expect.objectContaining({ code: "limit_exceeded" }),
    );
  });
});
