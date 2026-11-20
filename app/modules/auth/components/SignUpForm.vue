<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { signUpFormSchema, type SignUpFormInput } from "#shared/schemas/auth";
import { postSignUp } from "../api";

const errorMessage = ref<string | undefined>(undefined);
const mounted = useMounted();
const state = reactive<SignUpFormInput>({
  email: "",
  password: "",
  confirmPassword: "",
});

const { loggedIn, fetch: refreshSession } = useUserSession();

const onSubmit = async (event: FormSubmitEvent<SignUpFormInput>) => {
  errorMessage.value = undefined;

  try {
    const { email, password } = event.data;

    await postSignUp({ email, password });
    await refreshSession();
    if (!loggedIn.value) {
      errorMessage.value = "Не удалось загрузить сессию. Обновите страницу.";
      return;
    }
    await navigateTo("/app");
  } catch (error) {
    const status =
      error instanceof Error && "status" in error ? error.status : undefined;
    errorMessage.value =
      status === 429
        ? "Слишком много попыток. Попробуйте через минуту."
        : "Не удалось зарегистрироваться. Попробуйте снова.";
  }
};
</script>

<template>
  <UForm
    :schema="signUpFormSchema"
    :state="state"
    :disabled="!mounted"
    class="w-full max-w-85 space-y-4"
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

    <UFormField label="Пароль" name="password" hint="От 12 до 128 символов">
      <UInput
        v-model="state.password"
        class="w-full"
        type="password"
        autocomplete="new-password"
      />
    </UFormField>

    <UFormField label="Подтверждение пароля" name="confirmPassword">
      <UInput
        v-model="state.confirmPassword"
        class="w-full"
        type="password"
        autocomplete="new-password"
      />
    </UFormField>

    <UAlert
      v-if="errorMessage"
      role="alert"
      color="error"
      :description="errorMessage"
    />

    <UButton
      class="w-full justify-center text-xl"
      type="submit"
      variant="outline"
      loading-auto
    >
      Зарегистрироваться
    </UButton>
  </UForm>
</template>
