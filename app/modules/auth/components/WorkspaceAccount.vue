<script setup lang="ts">
import { postSignOut } from "../api";

const isLoading = ref<boolean>(false);

const { user, fetch: refreshSession } = useUserSession();
const toast = useToast();

const onSignOut = async () => {
  if (isLoading.value) {
    return;
  }

  isLoading.value = true;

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
  } finally {
    isLoading.value = false;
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
      :loading="isLoading"
      :disabled="isLoading"
      @click="onSignOut"
    >
      Выйти
    </UButton>
  </div>
</template>
