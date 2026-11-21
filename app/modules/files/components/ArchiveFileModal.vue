<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import {
  archiveFileSchema,
  extractFileSchema,
  type ArchiveFileInput,
  type ExtractFileInput,
} from "#shared/schemas/files";
import type { FileEntry } from "#shared/types/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { postArchive, postExtract } from "../api";

const ARCHIVE_OPERATIONS = {
  archive: {
    title: "Создать ZIP",
    description: "Архив появится рядом с исходным элементом.",
    nameLabel: "Имя ZIP-архива",
    submitLabel: "Создать",
    schema: archiveFileSchema,
    defaultName: (name: string) => `${name}.zip`,
    submit: postArchive,
  },
  extract: {
    title: "Распаковать ZIP",
    description:
      "Содержимое появится в новой папке рядом с архивом. Существующие файлы не заменяются.",
    nameLabel: "Имя новой папки",
    submitLabel: "Распаковать",
    schema: extractFileSchema,
    defaultName: (name: string) =>
      name.replace(/\.zip$/iu, "") || "Распаковано",
    submit: postExtract,
  },
};

const props = defineProps<{
  driveId: string;
  file: FileEntry;
  mode: keyof typeof ARCHIVE_OPERATIONS;
}>();
const isOpen = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ completed: [] }>();
const form = useTemplateRef<{ loading: boolean }>("form");
const errorMessage = ref<string | undefined>(undefined);
const state = reactive<ArchiveFileInput | ExtractFileInput>({ name: "" });

const operation = computed(() => ARCHIVE_OPERATIONS[props.mode]);
const isLoading = computed<boolean>(() => form.value?.loading ?? false);

watch(
  isOpen,
  (open) => {
    if (!open) return;
    errorMessage.value = undefined;
    state.name = operation.value.defaultName(props.file.name);
  },
  { immediate: true },
);

const onSubmit = async (
  event: FormSubmitEvent<ArchiveFileInput | ExtractFileInput>,
) => {
  errorMessage.value = undefined;
  try {
    await operation.value.submit(props.driveId, props.file.id, event.data);
  } catch (error) {
    errorMessage.value = fileErrorMessage(error);
    return;
  }

  isOpen.value = false;
  emit("completed");
};
</script>

<template>
  <UModal
    v-model:open="isOpen"
    :title="operation.title"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <UForm
        ref="form"
        :schema="operation.schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <p class="text-sm text-muted">{{ operation.description }}</p>
        <UFormField :label="operation.nameLabel" name="name">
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
          <UButton type="submit" loading-auto>
            {{ operation.submitLabel }}
          </UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>
