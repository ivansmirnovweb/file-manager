import type { DirectoryListing } from "#shared/types/files";

export const useFiles = (
  driveId: MaybeRefOrGetter<string>,
  parentId: MaybeRefOrGetter<string | undefined>,
) =>
  useFetch<DirectoryListing>(
    () => `/api/drives/${encodeURIComponent(toValue(driveId))}/files`,
    {
      query: { parentId: computed(() => toValue(parentId)) },
      dedupe: "defer",
      default: () => ({ entries: [], ancestors: [] }),
    },
  );
