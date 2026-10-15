<script setup lang="ts">
import type { Drive } from "#shared/types/drives";

import { deleteDrive, DRIVES_QUERY_KEY } from "../api";

const props = defineProps<{
  drive: Drive;
}>();

const isOpen = defineModel<boolean>("open", { required: true });
const isLoading = ref<boolean>(false);
const errorMessage = ref<string | undefined>(undefined);

watch(isOpen, (open) => {
  if (open) {
    errorMessage.value = undefined;
  }
});

const onDelete = async () => {
  if (isLoading.value) {
    return;
  }

  isLoading.value = true;
  errorMessage.value = undefined;

  try {
    await deleteDrive(props.drive.id);
  } catch {
    errorMessage.value = "Не удалось удалить диск. Попробуй снова.";
    isLoading.value = false;
    return;
  }

  isOpen.value = false;

  try {
    await refreshNuxtData(DRIVES_QUERY_KEY);
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <UModal
    v-model:open="isOpen"
    title="Удаление диска"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <div class="space-y-4">
        <p class="wrap-break-words">
          Вы уверены, что хотите удалить диск
          <strong>«{{ drive.name }}»</strong>?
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
        >
          Отмена
        </UButton>
        <UButton
          color="error"
          :loading="isLoading"
          :disabled="isLoading"
          @click="onDelete"
        >
          Удалить
        </UButton>
      </div>
    </template>
  </UModal>
</template>
