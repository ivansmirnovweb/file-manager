export type FileErrorCode =
  | "not_found"
  | "invalid_input"
  | "name_conflict"
  | "version_conflict"
  | "quota_exceeded"
  | "limit_exceeded"
  | "unsupported_format"
  | "invalid_content"
  | "storage_full";

export class FileOperationError extends Error {
  constructor(
    public readonly code: FileErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "FileOperationError";
  }
}
export const unavailable = () =>
  new FileOperationError("not_found", "Файл, папка или диск не найдены");

export const versionConflict = () =>
  new FileOperationError(
    "version_conflict",
    "Файл уже изменился. Загрузи актуальную версию.",
  );
