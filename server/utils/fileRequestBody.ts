import type { z } from "zod";
import { MAX_FILE_BYTES, MAX_TEXT_BYTES } from "#shared/schemas/files";
import { readLimitedBody, readLimitedJson } from "./httpInput";

type FileEvent = Parameters<typeof getHeader>[0];
const DEFAULT_JSON_BODY_BYTES = 4 * 1024;

// JSON-экранирование может увеличить объём текста в 6 раз.
// Ещё 4 КиБ оставляем для остальных полей и структуры запроса.
export const MAX_TEXT_JSON_BODY_BYTES =
  6 * MAX_TEXT_BYTES + DEFAULT_JSON_BODY_BYTES;

export const readLimitedFileBody = (
  event: FileEvent,
  maximum = MAX_FILE_BYTES,
) => readLimitedBody(event, maximum);

export const readFileJson = <T>(
  event: FileEvent,
  schema: z.ZodType<T>,
  maximum = DEFAULT_JSON_BODY_BYTES,
) => readLimitedJson(event, schema, maximum);
