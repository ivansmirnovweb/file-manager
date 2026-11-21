import { signUpSchema } from "#shared/schemas/auth";

import {
  EmailAlreadyExistsError,
  signUpUser,
} from "#server/modules/auth/auth.service";

export default defineEventHandler(async (event) => {
  const data = await readCredentials(
    event,
    signUpSchema,
    "Invalid registration data",
  );

  try {
    const user = await signUpUser(data);

    await replaceUserSession(event, { user });

    setResponseStatus(event, 201);

    return { user };
  } catch (error) {
    if (error instanceof EmailAlreadyExistsError) {
      throw createError({
        statusCode: 409,
        statusMessage: "Email already exists",
      });
    }

    throw error;
  }
});
