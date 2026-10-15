<script setup lang="ts">
import { DrivesNavigation, CreateDriveModal } from "@/modules/drives";

const isCreateOpen = ref<boolean>(false);
</script>

<template>
  <aside class="flex h-full flex-col gap-8 bg-elevated/50 p-4">
    <div class="flex items-center gap-2">
      <UIcon name="i-lucide-folder" class="size-6 text-primary" />
      <span class="text-lg font-semibold">Файловый менеджер</span>
    </div>

    <nav aria-label="Основная навигация">
      <DrivesNavigation @create="isCreateOpen = true" />
    </nav>

    <CreateDriveModal v-model:open="isCreateOpen" />
  </aside>
</template>
