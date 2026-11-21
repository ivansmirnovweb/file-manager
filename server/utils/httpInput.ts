import type { z } from "zod";

type RequestEvent = Parameters<typeof getHeader>[0];
const BODY_READ_TIMEOUT_MS = 30_000;

const bodyTooLarge = () =>
  createError({ statusCode: 413, message: "Превышен размер запроса" });

export const readLimitedBody = async (event: RequestEvent, maximum: number) => {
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

  const request = event.node.req;
  const chunks: Buffer[] = [];
  let length = 0;
  const timeout = setTimeout(
    () => request.destroy(new Error("Request body timeout")),
    BODY_READ_TIMEOUT_MS,
  );

  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += bytes.length;
      if (length > maximum) {
        setHeader(event, "Connection", "close");
        throw bodyTooLarge();
      }
      chunks.push(bytes);
    }
    return Buffer.concat(chunks, length);
  } finally {
    clearTimeout(timeout);
  }
};

export const readLimitedJson = async <T>(
  event: RequestEvent,
  schema: z.ZodType<T>,
  maximum: number,
  error?: { statusMessage: string },
): Promise<T> => {
  const bytes = await readLimitedBody(event, maximum);
  let value: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    value = JSON.parse(text);
  } catch {
    throw createError({
      statusCode: 400,
      ...(error ?? { message: "Некорректные данные запроса" }),
    });
  }
  return parseInput(schema, value, error);
};

export const parseInput = <T>(
  schema: z.ZodType<T>,
  value: unknown,
  error?: { statusMessage: string },
): T => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw createError({
    statusCode: 400,
    ...(error ?? {
      message: result.error.issues[0]?.message ?? "Некорректные данные запроса",
    }),
  });
};
