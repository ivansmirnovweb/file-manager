<script setup lang="ts">
import type { FormSubmitEvent } from "@nuxt/ui";
import { signUpFormSchema, type SignUpFormInput } from "#shared/schemas/auth";
import { postSignUp } from "../api";

const errorMessage = ref<string | undefined>(undefined);
const state = reactive<SignUpFormInput>({
  email: "",
  password: "",
  confirmPassword: "",
});

const { fetch: refreshSession } = useUserSession();

const onSubmit = async (event: FormSubmitEvent<SignUpFormInput>) => {
  errorMessage.value = undefined;

  try {
    const { email, password } = event.data;

    await postSignUp({ email, password });
    await refreshSession();
    await navigateTo("/app");
  } catch {
    errorMessage.value = "Не удалось зарегистрироваться. Попробуй снова.";
  }
};
</script>

<template>
  <UForm
    :schema="signUpFormSchema"
    :state="state"
    class="space-y-4 w-85"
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

    <UAlert v-if="errorMessage" color="error" :description="errorMessage" />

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
