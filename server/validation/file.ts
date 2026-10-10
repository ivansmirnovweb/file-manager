import { z } from "zod";

export const storagePathSchema = z
  .string()
  .min(1)
  .max(4096)
  .refine((value) => !value.includes("\0"), "Path must not contain a null byte")
  .refine((value) => !/^(?:[a-z]:)?[\\/]/i.test(value), "Path must be relative")
  .refine(
    (value) => !value.split(/[\\/]+/).includes(".."),
    "Path traversal is not allowed",
  );
