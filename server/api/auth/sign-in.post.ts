import { signInSchema } from "#shared/schemas/auth";

import {
  InvalidCredentialsError,
  signInUser,
} from "#server/modules/auth/auth.service";

export default defineEventHandler(async (event) => {
  const data = await readCredentials(
    event,
    signInSchema,
    "Invalid sign-in data",
  );

  try {
    const user = await signInUser(data);

    await replaceUserSession(event, { user });

    return { user };
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      throw createError({
        statusCode: 401,
        statusMessage: "Invalid credentials",
      });
    }

    throw error;
  }
});
