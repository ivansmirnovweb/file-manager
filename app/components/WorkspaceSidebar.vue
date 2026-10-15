<template>
  <aside class="flex h-full flex-col gap-8 bg-elevated/50 p-4">
    <div class="flex items-center gap-2">
      <UIcon name="i-lucide-folder" class="size-6 text-primary" />
      <span class="text-l font-semibold">Файловый менеджер</span>
    </div>

    <nav aria-label="Основная навигация">
      <UButton
        to="/app"
        exact
        icon="i-lucide-hard-drive"
        color="neutral"
        variant="ghost"
        active-variant="soft"
        class="w-full justify-start"
      >
        Мои диски
      </UButton>
    </nav>
  </aside>
</template>
