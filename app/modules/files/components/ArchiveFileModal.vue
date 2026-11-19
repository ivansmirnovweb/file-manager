<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import type { ComputedRef } from "vue";
import {
  archiveFileSchema,
  extractFileSchema,
  type ArchiveFileInput,
  type ExtractFileInput,
} from "#shared/schemas/files";
import type { FileEntry } from "#shared/types/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { postArchive, postExtract } from "../api";

const props = defineProps<{
  driveId: string;
  file: FileEntry;
  mode: "archive" | "extract";
}>();
const isOpen = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ completed: [] }>();
const form = useTemplateRef("form");
const isLoading: ComputedRef<boolean> = computed(
  () => form.value?.loading ?? false,
);
const errorMessage = ref<string | undefined>(undefined);
const state = reactive<ArchiveFileInput | ExtractFileInput>({ name: "" });
watch(
  isOpen,
  (open) => {
    if (!open) return;
    errorMessage.value = undefined;
    state.name =
      props.mode === "archive"
        ? `${props.file.name}.zip`
        : props.file.name.replace(/\.zip$/iu, "") || "Распаковано";
  },
  { immediate: true },
);
const onSubmit = async (
  event: FormSubmitEvent<ArchiveFileInput | ExtractFileInput>,
) => {
  errorMessage.value = undefined;
  try {
    if (props.mode === "archive")
      await postArchive(props.driveId, props.file.id, event.data);
    else await postExtract(props.driveId, props.file.id, event.data);
    isOpen.value = false;
    emit("completed");
  } catch (error) {
    errorMessage.value = fileErrorMessage(error);
  }
};
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="mode === 'archive' ? 'Создать ZIP' : 'Распаковать ZIP'"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <UForm
        ref="form"
        :schema="mode === 'archive' ? archiveFileSchema : extractFileSchema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <p class="text-sm text-muted">
          {{
            mode === "archive"
              ? "Архив появится рядом с исходным элементом."
              : "Содержимое появится в новой папке рядом с архивом. Существующие файлы не заменяются."
          }}
        </p>
        <UFormField
          :label="mode === 'archive' ? 'Имя ZIP-архива' : 'Имя новой папки'"
          name="name"
        >
          <UInput v-model="state.name" class="w-full" :disabled="isLoading" />
        </UFormField>
        <UAlert v-if="errorMessage" color="error" :description="errorMessage" />
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="outline"
            :disabled="isLoading"
            @click="isOpen = false"
            >Отмена</UButton
          >
          <UButton type="submit" loading-auto>{{
            mode === "archive" ? "Создать" : "Распаковать"
          }}</UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>
