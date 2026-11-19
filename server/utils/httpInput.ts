import type { z } from "zod";

export const parseInput = <T>(
  schema: z.ZodType<T>,
  value: unknown,
  error?: { statusMessage: string },
): T => {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw createError({
    statusCode: 400,
    ...(error ?? {
      message: result.error.issues[0]?.message ?? "Некорректные данные запроса",
    }),
  });
};
