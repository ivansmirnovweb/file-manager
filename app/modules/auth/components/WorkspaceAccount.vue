<script setup lang="ts">
import { postSignOut } from "../api";

const { user, fetch: refreshSession } = useUserSession();
const mounted = useMounted();
const toast = useToast();

const onSignOut = async () => {
  try {
    await postSignOut();
    await refreshSession();
    await navigateTo("/sign-in", { replace: true });
  } catch {
    toast.add({
      title: "Не удалось выйти",
      description: "Попробуй снова",
      color: "error",
    });
  }
};
</script>

<template>
  <div class="flex min-w-0 items-center gap-3">
    <span
      class="min-w-0 flex-1 truncate text-sm text-muted"
      :title="user?.email"
    >
      {{ user?.email }}
    </span>
    <UButton
      icon="i-lucide-log-out"
      color="neutral"
      variant="outline"
      class="shrink-0"
      :disabled="!mounted"
      loading-auto
      @click="onSignOut"
    >
      Выйти
    </UButton>
  </div>
</template>
