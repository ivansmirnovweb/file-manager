import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z.email("Введите корректный адрес почты").max(254, "Максимум 254 символа"),
  );

export const signInSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(12, "Пароль должен содержать минимум 12 символов")
    .max(128, "Пароль должен содержать максимум 128 символов"),
});

export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = signInSchema;

export type SignUpInput = z.infer<typeof signUpSchema>;

export const signUpFormSchema = signUpSchema
  .extend({
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Пароли не совпадают",
    path: ["confirmPassword"],
  });

export type SignUpFormInput = z.infer<typeof signUpFormSchema>;
