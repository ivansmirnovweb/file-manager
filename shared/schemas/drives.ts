import { z } from "zod";

export const driveNameSchema = z
  .string()
  .trim()
  .min(1, "Укажи название диска")
  .max(64, "Название не должно превышать 64 символа");

export const createDriveSchema = z.object({
  name: driveNameSchema,
});

export type CreateDriveInput = z.infer<typeof createDriveSchema>;
