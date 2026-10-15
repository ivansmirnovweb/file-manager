import type { CreateDriveInput } from "#shared/schemas/drives";
import type { Drive } from "#shared/types/drives";

import { httpClient } from "@/lib/api";

export const DRIVES_QUERY_KEY = "drives";

export const postDrive = (data: CreateDriveInput) =>
  httpClient<Drive>("/drives", {
    method: "POST",
    headers: { "X-File-Manager-Request": "1" },
    body: data,
  });

export const deleteDrive = (id: string) =>
  httpClient(`/drives/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-File-Manager-Request": "1" },
  });
