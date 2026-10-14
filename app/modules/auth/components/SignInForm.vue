<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { signInSchema, type SignInInput } from "#shared/schemas/auth";
import { postSignIn } from "../api";

const isLoading = ref<boolean>(false);
const errorMessage = ref<string | undefined>(undefined);
const state = reactive<SignInInput>({
  email: "",
  password: "",
});

const { fetch: refreshSession } = useUserSession();

const onSubmit = async (event: FormSubmitEvent<SignInInput>) => {
  if (isLoading.value) {
    return;
  }
  isLoading.value = true;
  errorMessage.value = undefined;

  try {
    await postSignIn(event.data);
    await refreshSession();
    await navigateTo("/app");
  } catch {
    errorMessage.value = "Не удалось войти. Проверь данные и попробуй снова.";
  } finally {
    isLoading.value = false;
  }
};
</script>

<template>
  <UForm
    class="space-y-4 w-85"
    :schema="signInSchema"
    :state="state"
    @submit="onSubmit"
  >
    <UFormField label="Почта" name="email">
      <UInput
        v-model="state.email"
        class="w-full"
        type="email"
        autocomplete="email"
      />
    </UFormField>
    <UFormField label="Пароль" name="password">
      <UInput
        v-model="state.password"
        class="w-full"
        type="password"
        autocomplete="current-password"
      />
    </UFormField>
    <UAlert v-if="errorMessage" color="error" :description="errorMessage" />
    <UButton
      class="w-full justify-center text-2xl"
      type="submit"
      variant="outline"
      :loading="isLoading"
      :disabled="isLoading"
    >
      Войти
    </UButton>
  </UForm>
</template>
