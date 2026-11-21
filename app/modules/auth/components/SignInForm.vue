<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { signInSchema, type SignInInput } from "#shared/schemas/auth";
import { postSignIn } from "../api";

const errorMessage = ref<string | undefined>(undefined);
const mounted = useMounted();
const state = reactive<SignInInput>({
  email: "",
  password: "",
});

const { loggedIn, fetch: refreshSession } = useUserSession();

const onSubmit = async (event: FormSubmitEvent<SignInInput>) => {
  errorMessage.value = undefined;

  try {
    await postSignIn(event.data);
    await refreshSession();
    if (!loggedIn.value) {
      errorMessage.value = "Не удалось загрузить сессию. Обновите страницу.";
      return;
    }
    await navigateTo("/app");
  } catch (error) {
    const status =
      error instanceof Error && "status" in error ? error.status : undefined;
    if (status === 401) {
      errorMessage.value = "Неверная почта или пароль.";
    } else if (status === 429) {
      errorMessage.value = "Слишком много попыток. Попробуйте через минуту.";
    } else {
      errorMessage.value = "Не удалось войти. Попробуйте снова.";
    }
  }
};
</script>

<template>
  <UForm
    class="w-full max-w-85 space-y-4"
    :schema="signInSchema"
    :state="state"
    :disabled="!mounted"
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
    <UAlert
      v-if="errorMessage"
      role="alert"
      color="error"
      :description="errorMessage"
    />
    <UButton
      class="w-full justify-center text-2xl"
      type="submit"
      variant="outline"
      loading-auto
    >
      Войти
    </UButton>
  </UForm>
</template>
