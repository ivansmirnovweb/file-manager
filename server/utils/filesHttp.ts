import { z } from "zod";
import { parseInput } from "./httpInput";
import { getPostgresError } from "../database/helpers/postgresError";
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
  return parseInput(schema, value);
};
const defineDriveFilesHandler = <T, P extends { id: string }>(
  paramsSchema: z.ZodType<P>,
  handler: (
    event: FileEvent,
    context: { ownerId: string; driveId: string } & Omit<P, "id">,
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
      const { id: driveId, ...fileParams } = await getValidatedRouterParams(
        event,
        (params) => parseInput(paramsSchema, params),
      );
      await requireOwnedDrive(user.id, driveId);
      setHeader(event, "Cache-Control", "no-store");
      setHeader(event, "X-Content-Type-Options", "nosniff");
      return await handler(event, { ...fileParams, ownerId: user.id, driveId });
    } catch (error) {
      if (error instanceof FileOperationError)
        throw createError({
          statusCode: fileErrorStatuses[error.code],
          message: error.message,
        });
      const postgres = getPostgresError(error);
      if (
        postgres?.code === "23505" &&
        postgres.constraint === "files_sibling_name_unique"
      )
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

const driveParams = z.object({ id: z.uuid() });
const fileParams = driveParams.extend({ fileId: z.uuid() });

export const defineFilesHandler = <T>(
  handler: (
    event: FileEvent,
    context: { ownerId: string; driveId: string },
  ) => Promise<T>,
) => defineDriveFilesHandler(driveParams, handler);

export const defineFileHandler = <T>(
  handler: (
    event: FileEvent,
    context: { ownerId: string; driveId: string; fileId: string },
  ) => Promise<T>,
) => defineDriveFilesHandler(fileParams, handler);
