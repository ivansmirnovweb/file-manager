import { createEnv } from "@t3-oss/env-nuxt";
import { z } from "zod";

export const env = createEnv({
  server: {
    DATABASE_URL: z.url().startsWith("postgresql://"),
    NUXT_SESSION_PASSWORD: z.string().min(32),
    FILE_STORAGE_ROOT: z.string().min(1).default("./storage"),
  },
  client: {},
});
