<script setup lang="ts">
import { useDrives } from "../composables/useDrives";

const route = useRoute();
const isExpanded = ref<boolean>(false);

const { data: drives, status, error, refresh } = useDrives();

const emit = defineEmits({
  create: [],
});

const activeDriveId = computed<string | undefined>(() => {
  const id = route.params.id;
  return typeof id === "string" ? id : undefined;
});
</script>

<template>
  <div class="space-y-1">
    <div
      class="flex items-center gap-1 p-1 rounded-md"
      :class="{ 'bg-elevated': route.path === '/app' }"
    >
      <UButton
        to="/app"
        icon="i-lucide-hard-drive"
        color="neutral"
        variant="ghost"
        class="min-w-0 flex-1 justify-start"
      >
        Мои диски
      </UButton>
      <UButton
        icon="i-lucide-plus"
        size="sm"
        aria-label="Создать диск"
        @click="emit('create')"
      />
      <UButton
        :icon="isExpanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
        size="sm"
        aria-label="Развернуть или свернуть диски"
        @click="isExpanded = !isExpanded"
      />
    </div>

    <div v-if="isExpanded" class="space-y-1 pl-4">
      <div v-if="status === 'pending' || status === 'idle'" role="status">
        <div
          v-for="index in 6"
          :key="index"
          class="flex items-center gap-2 rounded-md px-3 py-2"
        >
          <USkeleton class="size-4 shrink-0 motion-reduce:animate-none" />
          <USkeleton class="h-5 w-24 max-w-full motion-reduce:animate-none" />
        </div>
      </div>

      <div v-else-if="error" class="flex gap-2">
        <span class="text-sm text-error">Ошибка загрузки</span>
        <UButton size="xs" variant="outline" color="neutral" @click="refresh()">
          Повторить
        </UButton>
      </div>

      <p v-else-if="!drives?.length" class="px-3 py-2 text-sm text-muted">
        Нет дисков
      </p>

      <template v-else>
        <NuxtLink
          v-for="drive in drives"
          :key="drive.id"
          :to="`/app/drives/${drive.id}`"
          class="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-elevated"
          :class="{
            'bg-elevated font-medium': activeDriveId === drive.id,
          }"
        >
          <UIcon name="i-lucide-hard-drive" class="size-4 shrink-0" />

          <span class="truncate" :title="drive.name">
            {{ drive.name }}
          </span>
        </NuxtLink>
      </template>
    </div>
  </div>
</template>
