<script setup lang="ts">
import type { Drive } from "#shared/types/drives";

import { formatBytes } from "@/lib/helpers/formatBytes";

const props = defineProps<{
  drive: Drive;
}>();

const emit = defineEmits<{
  delete: [drive: Drive];
}>();

const usedPercent = computed<number>(() =>
  props.drive.capacity > 0
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round((props.drive.usedBytes / props.drive.capacity) * 100),
        ),
      )
    : 0,
);
</script>

<template>
  <UCard class="min-w-0">
    <div class="flex items-start gap-3">
      <div class="rounded-lg bg-elevated p-2.5 text-primary">
        <UIcon name="i-lucide-hard-drive" class="block size-6" />
      </div>

      <NuxtLink
        :to="`/app/drives/${drive.id}`"
        class="min-w-0 flex-1 rounded-sm py-2 font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
        :title="drive.name"
      >
        <span class="block truncate">{{ drive.name }}</span>
      </NuxtLink>

      <UButton
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        :aria-label="`Удалить диск «${drive.name}»`"
        @click="emit('delete', drive)"
      />
    </div>

    <div class="mt-6 space-y-2">
      <div class="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span class="text-muted">
          {{ formatBytes(drive.usedBytes) }} из
          {{ formatBytes(drive.capacity) }}
        </span>
        <span class="font-medium tabular-nums">{{ usedPercent }}%</span>
      </div>
      <UProgress
        :model-value="usedPercent"
        :max="100"
        :aria-label="`Заполненность диска «${drive.name}»`"
      />
    </div>
  </UCard>
</template>
