<script setup lang="ts">
import {
  getTextFileFormat,
  MAX_FILE_BYTES,
  MAX_TEXT_BYTES,
} from "#shared/schemas/files";
import type { FileEntry } from "#shared/types/files";
import { DRIVES_QUERY_KEY } from "@/modules/drives/api";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { formatBytes } from "@/lib/helpers/formatBytes";
import { postUpload } from "../api";
import { useFiles } from "../composables/useFiles";
import { useFileDownload } from "../composables/useFileDownload";
import ArchiveFileModal from "./ArchiveFileModal.vue";
import CreateFileModal from "./CreateFileModal.vue";
import DeleteFileModal from "./DeleteFileModal.vue";
import FileViewer from "./FileViewer.vue";

const props = defineProps<{ driveId: string }>();
const route = useRoute();
const parentId = computed(() =>
  typeof route.query.folder === "string" ? route.query.folder : undefined,
);
const { data, status, error, refresh } = await useFiles(
  () => props.driveId,
  parentId,
);
const { downloadFileToComputer } = useFileDownload();
const listing = computed(() => data.value ?? { entries: [], ancestors: [] });
const busy = ref<boolean>(false);
const message = ref<string | undefined>(undefined);
const createOpen = ref<boolean>(false);
const deleteOpen = ref<boolean>(false);
const archiveOpen = ref<boolean>(false);
const archiveMode = ref<"archive" | "extract">("archive");
const selected = ref<FileEntry | undefined>(undefined);
const viewer = ref<FileEntry | undefined>(undefined);
// Nuxt UI uses null to clear its file model and underlying file input.
const uploadedFile = ref<File | null>(null);
const listingBusy = computed(() => busy.value || status.value === "pending");
const folderLink = (id?: string) => ({
  path: route.path,
  query: { ...route.query, folder: id },
});
watch(parentId, () => {
  viewer.value = undefined;
  message.value = undefined;
});
const refreshFilesAndDrives = async () => {
  await Promise.all([refresh(), refreshNuxtData(DRIVES_QUERY_KEY)]);
};
const run = async (
  action: () => Promise<unknown>,
  { refreshAfter = true }: { refreshAfter?: boolean } = {},
) => {
  if (busy.value) return;
  busy.value = true;
  message.value = undefined;
  try {
    await action();
    if (refreshAfter) await refreshFilesAndDrives();
  } catch (cause) {
    message.value = fileErrorMessage(cause);
  } finally {
    busy.value = false;
  }
};
const onUploadSelected = async (file: File | null | undefined) => {
  if (!file || busy.value) return;
  // Let UFileUpload observe the selected value before clearing it, including on validation errors.
  await nextTick();
  try {
    if (file.size > MAX_FILE_BYTES) {
      message.value = "Файл превышает 10 МиБ";
      return;
    }
    await run(() => postUpload(props.driveId, file, parentId.value));
  } finally {
    uploadedFile.value = null;
  }
};
const onDownload = (entry: FileEntry) =>
  run(() => downloadFileToComputer(props.driveId, entry.id, entry.name), {
    refreshAfter: false,
  });

const openOperation = (
  entry: FileEntry,
  action: "delete" | "archive" | "extract",
) => {
  selected.value = entry;
  if (action === "delete") {
    deleteOpen.value = true;
    return;
  }
  archiveMode.value = action;
  archiveOpen.value = true;
};
const viewable = (entry: FileEntry) =>
  entry.kind === "file" &&
  entry.size <= MAX_TEXT_BYTES &&
  getTextFileFormat(entry.name) !== undefined;
</script>

<template>
  <section class="space-y-4" aria-label="Файлы и папки">
    <nav
      aria-label="Путь к папке"
      class="flex flex-wrap items-center gap-2 text-sm"
    >
      <NuxtLink :to="folderLink()" class="text-primary">Корень диска</NuxtLink>
      <template v-for="ancestor in listing.ancestors" :key="ancestor.id">
        <span aria-hidden="true">/</span>
        <NuxtLink
          :to="folderLink(ancestor.id)"
          class="wrap-anywhere text-primary"
          >{{ ancestor.name }}</NuxtLink
        >
      </template>
    </nav>
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="parentId"
        :to="folderLink(listing.ancestors.at(-2)?.id)"
        icon="i-lucide-arrow-up"
        color="neutral"
        variant="outline"
        :disabled="listingBusy"
        >Наверх</UButton
      >
      <UButton
        icon="i-lucide-plus"
        :disabled="listingBusy || !!error"
        @click="
          message = undefined;
          createOpen = true;
        "
        >Создать</UButton
      >
      <UFileUpload
        v-model="uploadedFile"
        :multiple="false"
        :dropzone="false"
        :preview="false"
        :disabled="listingBusy || !!error"
        @update:model-value="onUploadSelected"
      >
        <template #default="{ open }">
          <UButton
            icon="i-lucide-upload"
            color="neutral"
            variant="outline"
            :loading="busy"
            :disabled="listingBusy || !!error"
            @click="open()"
            >Загрузить файл</UButton
          >
        </template>
      </UFileUpload>
    </div>

    <UAlert v-if="message" color="error" :description="message" />
    <div
      v-if="status === 'pending' || status === 'idle'"
      role="status"
      aria-label="Загрузка файлов"
      class="space-y-2"
    >
      <USkeleton v-for="row in 3" :key="row" class="h-14 w-full" />
    </div>
    <div v-else-if="error" class="space-y-3">
      <UAlert
        color="error"
        title="Не удалось открыть папку"
        description="Папка удалена или недоступна. Можно вернуться в корень диска."
      />
      <UButton color="neutral" variant="outline" @click="refresh()"
        >Повторить</UButton
      >
    </div>
    <UAlert
      v-else-if="!listing.entries.length"
      icon="i-lucide-folder-open"
      color="neutral"
      title="Папка пуста"
      description="Создай файл, папку или загрузи файл с компьютера."
    />
    <ul v-else class="divide-y divide-default rounded-lg border border-default">
      <li
        v-for="entry in listing.entries"
        :key="entry.id"
        class="flex flex-wrap items-center gap-3 p-3"
      >
        <UIcon
          :name="
            entry.kind === 'directory' ? 'i-lucide-folder' : 'i-lucide-file'
          "
          class="size-5 shrink-0 text-primary"
        />
        <div class="min-w-0 flex-1">
          <NuxtLink
            v-if="entry.kind === 'directory'"
            :to="folderLink(entry.id)"
            class="wrap-anywhere font-medium text-primary"
            >{{ entry.name }}</NuxtLink
          >
          <UButton
            v-else-if="viewable(entry)"
            type="button"
            variant="link"
            class="h-auto p-0 text-left wrap-anywhere font-medium whitespace-normal"
            :disabled="busy"
            @click="viewer = entry"
          >
            {{ entry.name }}
          </UButton>
          <p v-else class="wrap-anywhere font-medium">{{ entry.name }}</p>
          <p class="text-xs text-muted">
            {{ entry.kind === "directory" ? "Папка" : formatBytes(entry.size) }}
          </p>
        </div>
        <div class="flex flex-wrap gap-1">
          <UButton
            v-if="viewable(entry)"
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="busy"
            @click="viewer = entry"
            >Просмотреть</UButton
          >
          <UButton
            v-if="entry.kind === 'file'"
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="busy"
            @click="onDownload(entry)"
            >Скачать</UButton
          >
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="busy"
            @click="openOperation(entry, 'archive')"
            >В ZIP</UButton
          >
          <UButton
            v-if="entry.kind === 'file' && /\.zip$/i.test(entry.name)"
            size="xs"
            color="neutral"
            variant="ghost"
            :disabled="busy"
            @click="openOperation(entry, 'extract')"
            >Распаковать</UButton
          >
          <UButton
            size="xs"
            color="error"
            variant="ghost"
            :disabled="busy"
            @click="openOperation(entry, 'delete')"
            >Удалить</UButton
          >
        </div>
      </li>
    </ul>
    <CreateFileModal
      v-model:open="createOpen"
      :drive-id="driveId"
      :parent-id="parentId"
      @completed="refreshFilesAndDrives"
    />
    <DeleteFileModal
      v-if="selected"
      :key="selected.id"
      v-model:open="deleteOpen"
      :drive-id="driveId"
      :file="selected"
      @completed="refreshFilesAndDrives"
    />
    <ArchiveFileModal
      v-if="selected"
      :key="`${selected.id}:${archiveMode}`"
      v-model:open="archiveOpen"
      :drive-id="driveId"
      :file="selected"
      :mode="archiveMode"
      @completed="refreshFilesAndDrives"
    />
    <FileViewer
      v-if="viewer"
      :key="viewer.id"
      :drive-id="driveId"
      :file="viewer"
      @close="viewer = undefined"
      @completed="refreshFilesAndDrives"
    />
  </section>
</template>
