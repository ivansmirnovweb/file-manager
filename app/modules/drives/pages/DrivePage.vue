<script setup lang="ts">
import { formatBytes } from "@/lib/helpers/formatBytes";
import FileManager from "@/modules/files/components/FileManager.vue";

import { useDrives } from "../composables/useDrives";

const route = useRoute();
const { data: drives, status, error, refresh } = await useDrives();
const drive = computed(() =>
  drives.value?.find((item) => item.id === route.params.id),
);
</script>

<template>
  <section class="space-y-4" aria-label="Виртуальный диск">
    <UButton
      to="/app"
      icon="i-lucide-arrow-left"
      color="neutral"
      variant="ghost"
    >
      Мои диски
    </UButton>

    <div
      v-if="!drive && (status === 'pending' || status === 'idle')"
      role="status"
    >
      <div class="flex items-start gap-3">
        <USkeleton class="mt-1 size-7 shrink-0 motion-reduce:animate-none" />
        <div class="min-w-0 flex-1 space-y-2">
          <USkeleton class="h-8 w-48 max-w-full motion-reduce:animate-none" />
          <USkeleton class="h-5 w-64 max-w-full motion-reduce:animate-none" />
        </div>
      </div>
    </div>

    <div v-else-if="error && !drive" class="space-y-3">
      <UAlert
        color="error"
        title="Не удалось загрузить диск"
        description="Попробуй загрузить данные снова."
      />
      <UButton color="neutral" variant="outline" @click="refresh()">
        Повторить
      </UButton>
    </div>

    <UAlert
      v-else-if="!drive"
      icon="i-lucide-hard-drive"
      color="neutral"
      title="Диск не найден"
      description="Диск удалён или недоступен для твоего аккаунта."
    />

    <template v-else>
      <div class="flex items-start gap-3">
        <UIcon
          name="i-lucide-hard-drive"
          class="mt-1 size-7 shrink-0 text-primary"
        />
        <div class="min-w-0 space-y-2">
          <h2 class="wrap-break-words text-2xl font-semibold">
            {{ drive.name }}
          </h2>
          <p class="text-sm text-muted">
            Занято {{ formatBytes(drive.usedBytes) }} из
            {{ formatBytes(drive.capacity) }}
          </p>
        </div>
      </div>
      <FileManager :key="drive.id" :drive-id="drive.id" />
    </template>
  </section>
</template>
