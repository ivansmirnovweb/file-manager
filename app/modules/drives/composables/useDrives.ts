import type { Drive } from "#shared/types/drives";
import { DRIVES_QUERY_KEY } from "../api";

export const useDrives = () =>
  useFetch<Drive[]>("/api/drives", {
    key: DRIVES_QUERY_KEY,
    dedupe: "defer",
    default: () => [],
  });
