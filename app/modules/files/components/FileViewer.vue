<script setup lang="ts">
import type { FileEntry } from "#shared/types/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { getFileContent } from "../api";

const props = defineProps<{ driveId: string; file: FileEntry }>();
const emit = defineEmits<{ close: [] }>();
const content = ref<string>("");
const loading = ref<boolean>(true);
const error = ref<string | undefined>(undefined);
const load = async () => {
  loading.value = true;
  error.value = undefined;
  try {
    const result = await getFileContent(props.driveId, props.file.id);
    content.value = result.content;
  } catch (cause) {
    error.value = fileErrorMessage(cause);
  } finally {
    loading.value = false;
  }
};
onMounted(load);
</script>

<template>
  <UModal
    :open="true"
    :title="file.name"
    :ui="{ content: 'sm:max-w-4xl' }"
    @update:open="
      (open) => {
        if (!open) emit('close');
      }
    "
  >
    <template #body>
      <div class="space-y-4">
        <p class="text-sm text-muted">Только просмотр · UTF-8 · до 1 МиБ</p>
        <USkeleton v-if="loading" class="h-80 w-full" />
        <template v-else-if="error">
          <UAlert color="error" :description="error" />
          <UButton color="neutral" variant="outline" @click="load">
            Повторить загрузку
          </UButton>
        </template>
        <UTextarea
          v-else
          :model-value="content"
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
