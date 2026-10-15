<script setup lang="ts">
import type { Drive } from "#shared/types/drives";

import CreateDriveModal from "../components/CreateDriveModal.vue";
import DeleteDriveModal from "../components/DeleteDriveModal.vue";
import DriveCard from "../components/DriveCard.vue";
import { useDrives } from "../composables/useDrives";

const { data: drives, status, error, refresh } = useDrives();
const isCreateOpen = ref<boolean>(false);
const isDeleteOpen = ref<boolean>(false);
const selectedDrive = ref<Drive | undefined>(undefined);

const onDelete = (drive: Drive) => {
  selectedDrive.value = drive;
  isDeleteOpen.value = true;
};
</script>

<template>
  <section class="space-y-4" aria-label="Мои диски">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <p class="text-sm text-muted">Виртуальные диски и свободное место</p>
      <UButton icon="i-lucide-plus" @click="isCreateOpen = true">
        Создать диск
      </UButton>
    </div>

    <div v-if="status === 'pending' || status === 'idle'" role="status">
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        <UCard v-for="index in 6" :key="index" class="min-w-0">
          <div class="flex items-start gap-3">
            <USkeleton
              class="size-11 shrink-0 rounded-lg motion-reduce:animate-none"
            />
            <div class="min-w-0 flex-1 py-2">
              <USkeleton class="h-6 w-3/4 motion-reduce:animate-none" />
            </div>
            <USkeleton class="size-8 shrink-0 motion-reduce:animate-none" />
          </div>
          <div class="mt-6 space-y-2">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <USkeleton class="h-5 w-36 motion-reduce:animate-none" />
              <USkeleton class="h-5 w-8 motion-reduce:animate-none" />
            </div>
            <USkeleton
              class="h-2 w-full rounded-full motion-reduce:animate-none"
            />
          </div>
        </UCard>
      </div>
    </div>

    <div v-else-if="error" class="space-y-3">
      <UAlert
        color="error"
        title="Не удалось загрузить диски"
        description="Попробуй загрузить список снова."
      />
      <UButton color="neutral" variant="outline" @click="refresh()">
        Повторить
      </UButton>
    </div>

    <UCard v-else-if="!drives?.length">
      <div class="flex flex-col items-center gap-3 py-8 text-center">
        <UIcon name="i-lucide-hard-drive" class="size-10 text-muted" />
        <h2 class="text-lg font-medium">Пока нет дисков</h2>
        <p class="text-sm text-muted">
          Создай первый диск, чтобы выделить место для файлов.
        </p>
      </div>
    </UCard>

    <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <DriveCard
        v-for="drive in drives"
        :key="drive.id"
        :drive="drive"
        @delete="onDelete"
      />
    </div>

    <CreateDriveModal v-model:open="isCreateOpen" />
    <DeleteDriveModal
      v-if="selectedDrive"
      v-model:open="isDeleteOpen"
      :drive="selectedDrive"
    />
  </section>
</template>
