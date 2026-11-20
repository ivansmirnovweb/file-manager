import type { z } from "zod";
import { MAX_FILE_BYTES, MAX_TEXT_BYTES } from "#shared/schemas/files";
import { parseInput } from "./httpInput";

type FileEvent = Parameters<typeof getHeader>[0];
const BODY_READ_TIMEOUT_MS = 30_000;
const DEFAULT_JSON_BODY_BYTES = 4 * 1024;

// JSON-экранирование может увеличить объём текста в 6 раз.
// Ещё 4 КиБ оставляем для остальных полей и структуры запроса.
export const MAX_TEXT_JSON_BODY_BYTES =
  6 * MAX_TEXT_BYTES + DEFAULT_JSON_BODY_BYTES;

const bodyTooLarge = () =>
  createError({ statusCode: 413, message: "Превышен размер запроса" });

const validateBodyHeaders = (event: FileEvent, maximum: number) => {
  const declaredLength = getHeader(event, "content-length");
  if (
    declaredLength &&
    (!/^\d+$/u.test(declaredLength) || Number(declaredLength) > maximum)
  ) {
    throw bodyTooLarge();
  }

  const encoding = getHeader(event, "content-encoding");
  if (encoding && encoding !== "identity") {
    throw createError({
      statusCode: 415,
      message: "Сжатое тело запроса не поддерживается",
    });
  }
};

export const readLimitedFileBody = async (
  event: FileEvent,
  maximum = MAX_FILE_BYTES,
): Promise<Buffer> => {
  validateBodyHeaders(event, maximum);

  const request = event.node.req;
  const chunks: Buffer[] = [];
  let length = 0;

  // Прерываем чтение, если клиент не успел передать всё тело за 30 секунд.
  const timeout = setTimeout(
    () => request.destroy(new Error("Upload timeout")),
    BODY_READ_TIMEOUT_MS,
  );

  try {
    for await (const chunk of request) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += bytes.length;
      if (length > maximum) throw bodyTooLarge();
      chunks.push(bytes);
    }
    return Buffer.concat(chunks, length);
  } finally {
    clearTimeout(timeout);
  }
};

export const readFileJson = async <T>(
  event: FileEvent,
  schema: z.ZodType<T>,
  maximum = DEFAULT_JSON_BODY_BYTES,
): Promise<T> => {
  const bytes = await readLimitedFileBody(event, maximum);
  let value: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    value = JSON.parse(text);
  } catch {
    throw createError({
      statusCode: 400,
      message: "Некорректные данные запроса",
    });
  }
  return parseInput(schema, value);
};
