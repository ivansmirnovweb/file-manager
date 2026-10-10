import { z } from "zod";

export const emailSchema = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());

export const passwordSchema = z.string().min(12).max(128);

export const credentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
