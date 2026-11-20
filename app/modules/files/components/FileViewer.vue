<script setup lang="ts">
import type { FileEntry } from "#shared/types/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { getFileContent } from "../api";

const props = defineProps<{ driveId: string; file: FileEntry }>();
const emit = defineEmits<{ close: [] }>();
const { data, status, error, refresh, clear } = useAsyncData(
  `file-content:${props.driveId}:${props.file.id}`,
  () => getFileContent(props.driveId, props.file.id),
  { server: false, getCachedData: () => undefined },
);
const isLoading = computed(
  () => status.value === "pending" || status.value === "idle",
);

onBeforeUnmount(clear);

const onOpenChange = (open: boolean) => {
  if (!open) emit("close");
};
</script>

<template>
  <UModal
    :open="true"
    :title="file.name"
    :ui="{ content: 'sm:max-w-4xl' }"
    @update:open="onOpenChange"
  >
    <template #body>
      <div class="space-y-4">
        <p class="text-sm text-muted">Только просмотр · UTF-8 · до 1 МиБ</p>
        <USkeleton v-if="isLoading" class="h-80 w-full" />
        <template v-else-if="error">
          <UAlert color="error" :description="fileErrorMessage(error)" />
          <UButton color="neutral" variant="outline" @click="refresh()">
            Повторить загрузку
          </UButton>
        </template>
        <UTextarea
          v-else
          :model-value="data?.content ?? ''"
          aria-label="Содержимое файла"
          :rows="18"
          class="w-full font-mono"
          readonly
          spellcheck="false"
        />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end">
        <UButton color="neutral" variant="outline" @click="emit('close')">
          Закрыть
        </UButton>
      </div>
    </template>
  </UModal>
</template>
