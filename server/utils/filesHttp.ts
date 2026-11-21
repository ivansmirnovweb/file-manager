import { z } from "zod";
import { parseInput } from "./httpInput";
import { getPostgresError } from "../database/helpers/postgresError";
import {
  FileOperationError,
  type FileErrorCode,
} from "../modules/files/files.errors";
import { requireOwnedDrive } from "../modules/files/files.service";

type FileEvent = Parameters<typeof getHeader>[0];
const FILE_ERROR_STATUSES: Record<FileErrorCode, number> = {
  not_found: 404,
  invalid_input: 400,
  name_conflict: 409,
  version_conflict: 409,
  quota_exceeded: 413,
  limit_exceeded: 413,
  unsupported_format: 415,
  invalid_content: 422,
  storage_full: 507,
};
const driveParams = z.object({ id: z.uuid() });
const fileParams = driveParams.extend({ fileId: z.uuid() });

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

const toFileHttpError = (error: unknown) => {
  if (error instanceof FileOperationError) {
    return createError({
      statusCode: FILE_ERROR_STATUSES[error.code],
      message: error.message,
    });
  }

  const postgres = getPostgresError(error);
  if (
    postgres?.code === "23505" &&
    postgres.constraint === "files_sibling_name_unique"
  ) {
    return createError({
      statusCode: 409,
      message: "Элемент с таким именем уже существует",
    });
  }

  if (isError(error)) return error;

  console.error("Files operation failed");
  return createError({
    statusCode: 500,
    message: "Не удалось выполнить операцию с файлами",
  });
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
      throw toFileHttpError(error);
    }
  });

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
