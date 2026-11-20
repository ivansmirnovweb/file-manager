import { z } from "zod";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TEXT_BYTES = 1024 * 1024;
export const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024;
export const MAX_ENTRIES = 1000;
export const MAX_DEPTH = 32;
export const MAX_TEXT_DEPTH = 64;

const TEXT_FILE_FORMATS = ["txt", "json", "xml"] as const;

export const getTextFileFormat = (name: string) => {
  const separator = name.lastIndexOf(".");
  if (separator === -1) return undefined;

  const extension = name.slice(separator + 1).toLowerCase();
  return TEXT_FILE_FORMATS.find((format) => format === extension);
};

export const fileNameSchema = z
  .string()
  .min(1, "Укажи имя")
  .refine(
    (name) =>
      new TextEncoder().encode(name).length <= 255 &&
      !/[<>:"/\\|?*]/u.test(name) &&
      !Array.from(name).some(
        (character) =>
          character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      ) &&
      !/[. ]$/u.test(name) &&
      name.trim() === name &&
      name !== "." &&
      name !== ".." &&
      !/^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/iu.test(name),
    "Недопустимое имя файла или папки",
  );
export const directoryQuerySchema = z.object({ parentId: z.uuid().optional() });
const textContentSchema = z
  .string()
  .refine(
    (content) => new TextEncoder().encode(content).length <= MAX_TEXT_BYTES,
    "Содержимое превышает 1 МиБ",
  );
export const createFileSchema = z
  .discriminatedUnion("kind", [
    z.object({
      parentId: z.uuid().optional(),
      name: fileNameSchema,
      kind: z.literal("directory"),
      content: z.undefined().optional(),
    }),
    z.object({
      parentId: z.uuid().optional(),
      name: fileNameSchema,
      kind: z.enum(TEXT_FILE_FORMATS),
      content: textContentSchema,
    }),
  ])
  .refine(
    (value) =>
      value.kind === "directory" ||
      getTextFileFormat(value.name) === value.kind,
    {
      message: "Расширение должно соответствовать типу файла",
      path: ["name"],
    },
  );
export const updateFileContentSchema = z.object({
  content: textContentSchema,
  expectedVersion: z.number().int().positive().max(2_147_483_647),
});

export const archiveFileSchema = z.object({
  name: fileNameSchema.refine(
    (name) => name.toLowerCase().endsWith(".zip"),
    "Укажи расширение .zip",
  ),
});
export const extractFileSchema = z.object({ name: fileNameSchema });
export type CreateFileInput = z.infer<typeof createFileSchema>;
export type UpdateFileContentInput = z.infer<typeof updateFileContentSchema>;
export type ArchiveFileInput = z.infer<typeof archiveFileSchema>;
export type ExtractFileInput = z.infer<typeof extractFileSchema>;
