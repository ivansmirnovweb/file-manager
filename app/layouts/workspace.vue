<template>
  <div class="flex min-h-screen">
    <aside class="w-64 border-r p-4">
      <!-- Навигация по дискам -->
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <header class="border-b p-4">
        <!-- Хедер приложения -->
      </header>

      <main class="flex-1 p-6">
        <slot />
      </main>
    </div>
  </div>
</template>
