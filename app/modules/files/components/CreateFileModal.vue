<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { createFileSchema, type CreateFileInput } from "#shared/schemas/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { postFile } from "../api";

const props = defineProps<{ driveId: string; parentId?: string }>();
const isOpen = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ completed: [] }>();
const isLoading = ref<boolean>(false);
const errorMessage = ref<string | undefined>(undefined);
const state = reactive<CreateFileInput>({
  name: "Новый файл.txt",
  kind: "txt",
  content: "",
});
const kinds = [
  { label: "Текстовый файл", value: "txt" },
  { label: "JSON", value: "json" },
  { label: "XML", value: "xml" },
  { label: "Папка", value: "directory" },
];
watch(
  () => state.kind,
  (kind) => {
    state.name = kind === "directory" ? "Новая папка" : `Новый файл.${kind}`;
    state.content =
      kind === "directory"
        ? undefined
        : kind === "json"
          ? "{}"
          : kind === "xml"
            ? "<root/>"
            : "";
  },
);
watch(isOpen, (open) => {
  if (open) errorMessage.value = undefined;
});
const onSubmit = async (event: FormSubmitEvent<CreateFileInput>) => {
  if (isLoading.value) return;
  isLoading.value = true;
  errorMessage.value = undefined;
  try {
    await postFile(props.driveId, { ...event.data, parentId: props.parentId });
    isOpen.value = false;
    emit("completed");
  } catch (error) {
    errorMessage.value = fileErrorMessage(error);
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <UModal
    v-model:open="isOpen"
    title="Создать файл или папку"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <UForm
        :schema="createFileSchema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Тип" name="kind">
          <USelect
            v-model="state.kind"
            :items="kinds"
            class="w-full"
            :disabled="isLoading"
          />
        </UFormField>
        <UFormField
          :label="
            state.kind === 'directory' ? 'Имя папки' : 'Имя с расширением'
          "
          name="name"
        >
          <UInput v-model="state.name" class="w-full" :disabled="isLoading" />
        </UFormField>
        <UFormField
          v-if="state.kind !== 'directory'"
          label="Содержимое"
          name="content"
          description="UTF-8 · до 1 МиБ"
        >
          <UTextarea
            v-model="state.content"
            :rows="10"
            class="w-full font-mono"
            :disabled="isLoading"
            spellcheck="false"
          />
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
          <UButton type="submit" :loading="isLoading" :disabled="isLoading"
            >Создать</UButton
          >
        </div>
      </UForm>
    </template>
  </UModal>
</template>
