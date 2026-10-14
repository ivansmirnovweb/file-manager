<script setup lang="ts">
import SignInForm from "../components/SignInForm.vue";
</script>

<template>
  <div class="flex flex-col items-center gap-6">
    <h1 class="text-3xl">Files</h1>
    <SignInForm />
    <p class="text-sm text-muted">
      Нет аккаунта?
      <NuxtLink to="/sign-up" class="text-primary hover:underline">
        Зарегистрироваться
      </NuxtLink>
    </p>
  </div>
</template>
