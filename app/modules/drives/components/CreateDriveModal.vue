<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";

import {
  createDriveSchema,
  type CreateDriveInput,
} from "#shared/schemas/drives";

import { DRIVES_QUERY_KEY, postDrive } from "../api";

const isOpen = defineModel<boolean>("open", {
  required: true,
});

const isLoading = ref<boolean>(false);
const errorMessage = ref<string | undefined>(undefined);

const state = reactive<CreateDriveInput>({
  name: "",
});

const onSubmit = async (event: FormSubmitEvent<CreateDriveInput>) => {
  if (isLoading.value) {
    return;
  }

  isLoading.value = true;
  errorMessage.value = undefined;

  try {
    await postDrive(event.data);

    isOpen.value = false;
    await refreshNuxtData(DRIVES_QUERY_KEY);
  } catch {
    errorMessage.value = "Не удалось создать диск. Попробуй снова.";
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <UModal
    v-model:open="isOpen"
    title="Создать диск"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <UForm
        :schema="createDriveSchema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Название диска" name="name">
          <UInput v-model="state.name" class="w-full" autocomplete="off" />
        </UFormField>

        <UAlert v-if="errorMessage" color="error" :description="errorMessage" />

        <div class="flex justify-end gap-2">
          <UButton
            type="button"
            color="neutral"
            variant="outline"
            :disabled="isLoading"
            @click="isOpen = false"
          >
            Отмена
          </UButton>

          <UButton type="submit" :loading="isLoading" :disabled="isLoading">
            Создать
          </UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>
