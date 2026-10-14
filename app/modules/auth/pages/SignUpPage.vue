<script setup lang="ts">
import SignUpForm from "../components/SignUpForm.vue";
</script>

<template>
  <div class="flex flex-col items-center gap-6">
    <h1 class="text-3xl">Files</h1>
    <SignUpForm />
    <p class="text-sm text-muted">
      Уже есть аккаунт?
      <NuxtLink to="/sign-in" class="text-primary hover:underline">
        Войти
      </NuxtLink>
    </p>
  </div>
</template>
