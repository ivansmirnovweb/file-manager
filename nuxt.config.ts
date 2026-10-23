// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  telemetry: false,
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  modules: ["@nuxt/ui", "@nuxt/eslint", "@vueuse/nuxt", "nuxt-auth-utils"],
  eslint: {
    config: {
      import: true,
      tooling: true,
      typescript: { strict: true },
    },
  },
  css: ["~/assets/css/main.css"],
  nitro: {
    externals: {
      inline: [/[\\/]node_modules[\\/]nuxt[\\/]dist[\\/]/],
    },
  },
  // nitro: {
  //     preset: "node-server",
  // },
});
