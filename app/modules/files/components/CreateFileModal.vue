<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { createFileSchema, type CreateFileInput } from "#shared/schemas/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { postFile } from "../api";

const FILE_KIND_OPTIONS = [
  { label: "Текстовый файл", value: "txt" },
  { label: "JSON", value: "json" },
  { label: "XML", value: "xml" },
  { label: "Папка", value: "directory" },
];

const FILE_KIND_DEFAULTS = {
  txt: { name: "Новый файл.txt", content: "" },
  json: { name: "Новый файл.json", content: "{}" },
  xml: { name: "Новый файл.xml", content: "<root/>" },
  directory: { name: "Новая папка", content: undefined },
} satisfies Record<
  CreateFileInput["kind"],
  Pick<CreateFileInput, "name" | "content">
>;

const props = defineProps<{ driveId: string; parentId?: string }>();
const isOpen = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ completed: [] }>();

const state = reactive<CreateFileInput>({
  kind: "txt",
  ...FILE_KIND_DEFAULTS.txt,
});
const errorMessage = ref<string | undefined>(undefined);
const form = useTemplateRef<{ loading: boolean }>("form");

const isLoading = computed<boolean>(() => form.value?.loading ?? false);

watch(
  () => state.kind,
  (kind) => {
    const { name, content } = FILE_KIND_DEFAULTS[kind];
    state.name = name;
    state.content = content;
  },
);
watch(isOpen, (open) => {
  if (open) errorMessage.value = undefined;
});

const onSubmit = async (event: FormSubmitEvent<CreateFileInput>) => {
  const payload = { ...event.data, parentId: props.parentId };
  errorMessage.value = undefined;

  try {
    await postFile(props.driveId, payload);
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
    title="Создать файл или папку"
    :dismissible="!isLoading"
    :close="!isLoading"
  >
    <template #body>
      <UForm
        ref="form"
        :schema="createFileSchema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Тип" name="kind">
          <USelect
            v-model="state.kind"
            :items="FILE_KIND_OPTIONS"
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
          <UButton type="submit" loading-auto>Создать</UButton>
        </div>
      </UForm>
    </template>
  </UModal>
</template>
