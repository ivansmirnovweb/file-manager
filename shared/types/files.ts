export type FileEntry = {
  id: string;
  parentId: string | null;
  name: string;
  kind: "file" | "directory";
  size: number;
  createdAt: string;
  updatedAt: string;
};
export type DirectoryListing = {
  entries: FileEntry[];
  ancestors: Pick<FileEntry, "id" | "name">[];
};
export type FileContent = { content: string; version: number };
