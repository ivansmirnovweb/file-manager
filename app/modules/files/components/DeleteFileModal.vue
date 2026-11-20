<script setup lang="ts">
import type { FileEntry } from "#shared/types/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { removeFile } from "../api";

const props = defineProps<{ driveId: string; file: FileEntry }>();
const isOpen = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ completed: [] }>();
const isLoading = ref<boolean>(false);
const errorMessage = ref<string | undefined>(undefined);
watch(isOpen, (open) => {
  if (open) errorMessage.value = undefined;
});
const onDelete = async () => {
  if (isLoading.value) return;
  isLoading.value = true;
  errorMessage.value = undefined;

  try {
    await removeFile(props.driveId, props.file.id);
  } catch (error) {
    errorMessage.value = fileErrorMessage(error);
    return;
  } finally {
    isLoading.value = false;
  }

  isOpen.value = false;
  emit("completed");
};
</script>

<template>
  <UModal
    v-model:open="isOpen"
    title="Удаление"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <div class="space-y-4">
        <p class="wrap-anywhere">
          Удалить «{{ file.name }}»{{
            file.kind === "directory" ? " и всё содержимое" : ""
          }}? Восстановление недоступно.
        </p>
        <UAlert v-if="errorMessage" color="error" :description="errorMessage" />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="outline"
          :disabled="isLoading"
          @click="isOpen = false"
          >Отмена</UButton
        >
        <UButton
          color="error"
          :loading="isLoading"
          :disabled="isLoading"
          @click="onDelete"
          >Удалить</UButton
        >
      </div>
    </template>
  </UModal>
</template>
