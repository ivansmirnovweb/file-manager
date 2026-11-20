import type {
  ArchiveFileInput,
  CreateFileInput,
  ExtractFileInput,
  UpdateFileContentInput,
} from "#shared/schemas/files";
import type { FileContent } from "#shared/types/files";
import { httpClient } from "@/lib/api";

const base = (driveId: string) =>
  `/drives/${encodeURIComponent(driveId)}/files`;

const item = (driveId: string, fileId: string) =>
  `${base(driveId)}/${encodeURIComponent(fileId)}`;

const headers = { "X-File-Manager-Request": "1" };

export const postFile = (driveId: string, body: CreateFileInput) =>
  httpClient(base(driveId), { method: "POST", body, headers });

export const removeFile = (driveId: string, fileId: string) =>
  httpClient(item(driveId, fileId), { method: "DELETE", headers });

export const getFileContent = (driveId: string, fileId: string) =>
  httpClient<FileContent>(`${item(driveId, fileId)}/content`);

export const patchFileContent = (
  driveId: string,
  fileId: string,
  body: UpdateFileContentInput,
) =>
  httpClient<FileContent>(`${item(driveId, fileId)}/content`, {
    method: "PATCH",
    body,
    headers,
  });

export const postUpload = (driveId: string, file: File, parentId?: string) =>
  httpClient(`${base(driveId)}/upload`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/octet-stream" },
    query: { parentId, name: file.name },
    body: file,
  });

export const postArchive = (
  driveId: string,
  fileId: string,
  body: ArchiveFileInput,
) =>
  httpClient(`${item(driveId, fileId)}/archive`, {
    method: "POST",
    headers,
    body,
  });

export const postExtract = (
  driveId: string,
  fileId: string,
  body: ExtractFileInput,
) =>
  httpClient(`${item(driveId, fileId)}/extract`, {
    method: "POST",
    headers,
    body,
  });

export const getFileDownload = (driveId: string, fileId: string) =>
  httpClient<Blob>(`${item(driveId, fileId)}/download`);
