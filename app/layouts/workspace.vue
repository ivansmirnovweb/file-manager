<script setup lang="ts">
import WorkspaceAccount from "@/modules/auth/components/WorkspaceAccount.vue";

const route = useRoute();
const pageTitle = computed(() =>
  typeof route.meta.title === "string" ? route.meta.title : "Файловый менеджер",
);
</script>

<template>
  <div class="flex min-h-dvh bg-default text-default">
    <div class="w-72 shrink-0 border-r border-default">
      <WorkspaceSidebar />
    </div>

    <div class="flex min-w-0 flex-1 flex-col">
      <header class="flex items-center gap-3 border-b border-default px-6 py-3">
        <h1 class="min-w-0 flex-1 truncate text-lg font-semibold">
          {{ pageTitle }}
        </h1>

        <WorkspaceAccount class="max-w-md" />
      </header>

      <main class="min-w-0 flex-1 p-6">
        <slot />
      </main>
    </div>
  </div>
</template>
