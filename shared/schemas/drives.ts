import { z } from "zod";

export const driveNameSchema = z.string().trim().min(1).max(64);
