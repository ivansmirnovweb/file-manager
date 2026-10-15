import { z } from "zod";
import { MAX_FILE_BYTES } from "#shared/schemas/files";
import {
  FileOperationError,
  type FileErrorCode,
} from "../modules/files/files.errors";
import { requireOwnedDrive } from "../modules/files/files.service";

type FileEvent = Parameters<typeof getQuery>[0];
let activeRequests = 0;
const fileErrorStatuses: Record<FileErrorCode, number> = {
  not_found: 404,
  invalid_input: 400,
  name_conflict: 409,
  quota_exceeded: 413,
  limit_exceeded: 413,
  unsupported_format: 415,
  invalid_content: 422,
  storage_full: 507,
};

export const assertFileMutationOrigin = (event: FileEvent) => {
  const origin = getHeader(event, "origin");
  if (
    getHeader(event, "x-file-manager-request") !== "1" ||
    getHeader(event, "sec-fetch-site") === "cross-site" ||
    (origin && origin !== getRequestURL(event).origin)
  ) {
    throw createError({
      statusCode: 403,
      message: "Недопустимый источник запроса",
    });
  }
};

export const readLimitedFileBody = async (
  event: FileEvent,
  maximum = MAX_FILE_BYTES,
): Promise<Buffer> => {
  const declared = getHeader(event, "content-length");
  if (declared && (!/^\d+$/u.test(declared) || Number(declared) > maximum))
    throw createError({ statusCode: 413, message: "Превышен размер запроса" });
  if (
    getHeader(event, "content-encoding") &&
    getHeader(event, "content-encoding") !== "identity"
  )
    throw createError({
      statusCode: 415,
      message: "Сжатое тело запроса не поддерживается",
    });
  const chunks: Buffer[] = [];
  let length = 0;
  const timeout = setTimeout(
    () => event.node.req.destroy(new Error("Upload timeout")),
    30_000,
  );
  try {
    for await (const chunk of event.node.req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += bytes.length;
      if (length > maximum)
        throw createError({
          statusCode: 413,
          message: "Превышен размер запроса",
        });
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
  maximum = 4096,
): Promise<T> => {
  const bytes = await readLimitedFileBody(event, maximum);
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw createError({
      statusCode: 400,
      message: "Некорректные данные запроса",
    });
  }
  return parseFileInput(schema, value);
};
export const parseFileInput = <T>(schema: z.ZodType<T>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (!result.success)
    throw createError({
      statusCode: 400,
      message: result.error.issues[0]?.message ?? "Некорректные данные запроса",
    });
  return result.data;
};
const postgresCode = (error: unknown): string | undefined => {
  if (!error || typeof error !== "object") return;
  if ("code" in error && typeof error.code === "string") return error.code;
  if ("cause" in error && error.cause !== error)
    return postgresCode(error.cause);
};
export const defineFilesHandler = <T>(
  handler: (
    event: FileEvent,
    context: { ownerId: string; driveId: string; fileId?: string },
  ) => Promise<T>,
) =>
  defineEventHandler(async (event) => {
    const { user } = await requireUserSession(event);
    if (activeRequests >= 4)
      throw createError({
        statusCode: 503,
        message: "Сервер занят. Попробуй снова.",
      });
    activeRequests++;
    try {
      if (event.method !== "GET") assertFileMutationOrigin(event);
      const driveId = parseFileInput(z.uuid(), getRouterParam(event, "id"));
      const parameter = getRouterParam(event, "fileId");
      const fileId =
        parameter === undefined
          ? undefined
          : parseFileInput(z.uuid(), parameter);
      await requireOwnedDrive(user.id, driveId);
      setHeader(event, "Cache-Control", "no-store");
      setHeader(event, "X-Content-Type-Options", "nosniff");
      return await handler(event, { ownerId: user.id, driveId, fileId });
    } catch (error) {
      if (error instanceof FileOperationError)
        throw createError({
          statusCode: fileErrorStatuses[error.code],
          message: error.message,
        });
      if (postgresCode(error) === "23505")
        throw createError({
          statusCode: 409,
          message: "Элемент с таким именем уже существует",
        });
      if (isError(error)) throw error;
      console.error("Files operation failed");
      throw createError({
        statusCode: 500,
        message: "Не удалось выполнить операцию с файлами",
      });
    } finally {
      activeRequests--;
    }
  });
