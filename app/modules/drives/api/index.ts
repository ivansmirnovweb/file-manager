import type { CreateDriveInput } from "#shared/schemas/drives";
import type { Drive } from "#shared/types/drives";

import { httpClient } from "@/lib/api";

export const DRIVES_QUERY_KEY = "drives";

export const getDrives = () => httpClient<Drive[]>("/drives");

export const postDrive = (data: CreateDriveInput) =>
  httpClient<Drive>("/drives", {
    method: "POST",
    body: data,
  });

export const deleteDrive = (id: string) =>
  httpClient(`/drives/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
