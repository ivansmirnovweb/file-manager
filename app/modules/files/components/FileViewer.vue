<script setup lang="ts">
import type { UpdateFileContentInput } from "#shared/schemas/files";
import type { FileContent, FileEntry } from "#shared/types/files";
import { fileErrorMessage } from "@/lib/helpers/fileErrorMessage";
import { getFileContent, patchFileContent } from "../api";

const props = defineProps<{ driveId: string; file: FileEntry }>();
const emit = defineEmits<{ close: []; completed: [] }>();

const draft = ref<UpdateFileContentInput>();
const saveError = ref<string>();
const isSaving = ref(false);
const hasConflict = ref(false);
const { data, status, error, refresh, clear } = useAsyncData(
  `file-content:${props.driveId}:${props.file.id}`,
  () => getFileContent(props.driveId, props.file.id),
  { server: false, getCachedData: () => undefined },
);
const isLoading = computed(
  () => status.value === "pending" || status.value === "idle",
);
const isDirty = computed(() => {
  const currentDraft = draft.value;
  return (
    currentDraft !== undefined && currentDraft.content !== data.value?.content
  );
});
const canClose = computed(() => !isDirty.value && !isSaving.value);

onBeforeUnmount(clear);

const onOpenChange = (open: boolean) => {
  if (!open && canClose.value) emit("close");
};

const onStartEditing = () => {
  const snapshot = data.value;
  if (!snapshot) return;

  draft.value = {
    content: snapshot.content,
    expectedVersion: snapshot.version,
  };
};

const onContentChange = (content: string) => {
  if (draft.value && !isSaving.value) draft.value.content = content;
};

const onCancelEdit = () => {
  draft.value = undefined;
  saveError.value = undefined;
  hasConflict.value = false;
};

const onReloadLatest = async () => {
  onCancelEdit();
  await refresh();
};

const onSave = async () => {
  const input = draft.value;
  if (!input || !isDirty.value || isSaving.value || hasConflict.value) return;

  isSaving.value = true;
  saveError.value = undefined;

  let saved: FileContent;
  try {
    saved = await patchFileContent(props.driveId, props.file.id, input);
  } catch (error) {
    saveError.value = fileErrorMessage(error);
    hasConflict.value =
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      error.statusCode === 409;
    return;
  } finally {
    isSaving.value = false;
  }

  data.value = saved;
  onCancelEdit();
  emit("completed");
};
</script>

<template>
  <UModal
    :open="true"
    :title="file.name"
    :ui="{ content: 'sm:max-w-4xl' }"
    :dismissible="canClose"
    :close="canClose"
    @update:open="onOpenChange"
  >
    <template #body>
      <div class="space-y-4">
        <p class="text-sm text-muted">UTF-8 · до 1 МиБ</p>
        <USkeleton v-if="isLoading" class="h-80 w-full" />
        <template v-else-if="error">
          <UAlert color="error" :description="fileErrorMessage(error)" />
          <UButton color="neutral" variant="outline" @click="refresh()">
            Повторить загрузку
          </UButton>
        </template>
        <UTextarea
          v-else
          :model-value="draft?.content ?? data?.content ?? ''"
          aria-label="Содержимое файла"
          :rows="18"
          class="w-full font-mono"
          :readonly="!draft || isSaving"
          spellcheck="false"
          @update:model-value="onContentChange"
        />
        <UAlert v-if="saveError" color="error" :description="saveError" />
      </div>
    </template>
    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <template v-if="draft">
          <UButton
            v-if="hasConflict"
            color="neutral"
            variant="outline"
            @click="onReloadLatest"
          >
            Отбросить черновик и загрузить актуальную версию
          </UButton>
          <UButton
            v-else
            color="neutral"
            variant="outline"
            :disabled="isSaving"
            @click="onCancelEdit"
          >
            Отменить
          </UButton>
          <UButton
            :disabled="!isDirty || isSaving || hasConflict"
            :loading="isSaving"
            @click="onSave"
          >
            Сохранить
          </UButton>
        </template>
        <template v-else>
          <UButton
            color="neutral"
            variant="outline"
            @click="onOpenChange(false)"
          >
            Закрыть
          </UButton>
          <UButton v-if="data && !isLoading && !error" @click="onStartEditing">
            Редактировать
          </UButton>
        </template>
      </div>
    </template>
  </UModal>
</template>
