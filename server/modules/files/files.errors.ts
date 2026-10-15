export type FileErrorCode =
  | "not_found"
  | "invalid_input"
  | "name_conflict"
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
