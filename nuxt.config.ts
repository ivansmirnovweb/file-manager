// https://nuxt.com/docs/api/configuration/nuxt-config
const excludeUnitTests = { exclude: ["../**/*.test.ts"] };

export default defineNuxtConfig({
  telemetry: false,
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },
  modules: ["@nuxt/ui", "@nuxt/eslint", "@vueuse/nuxt", "nuxt-auth-utils"],
  typescript: {
    appTsConfig: excludeUnitTests,
    serverTsConfig: excludeUnitTests,
    sharedTsConfig: excludeUnitTests,
  },
  eslint: {
    config: {
      import: true,
      tooling: true,
      typescript: { strict: true },
    },
  },
  css: ["~/assets/css/main.css"],
  runtimeConfig: {
    session: {
      maxAge: 60 * 60 * 24,
      sessionHeader: false,
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  routeRules: {
    "/api/_auth/session": { headers: { "Cache-Control": "no-store" } },
    "/app/**": { headers: { "Cache-Control": "no-store" } },
  },
  nitro: {
    externals: {
      inline: [/[\\/]node_modules[\\/]nuxt[\\/]dist[\\/]/],
    },
  },
  // nitro: {
  //     preset: "node-server",
  // },
});
