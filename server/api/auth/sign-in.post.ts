import { signInSchema } from "#shared/schemas/auth";

import {
  InvalidCredentialsError,
  signInUser,
} from "../../modules/auth/auth.service";

export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");

  const data = await readValidatedBody(event, (body) => {
    const result = signInSchema.safeParse(body);

    if (!result.success) {
      throw createError({
        statusCode: 400,
        statusMessage: "Invalid sign-in data",
      });
    }

    return result.data;
  });

  try {
    const user = await signInUser(data);

    await replaceUserSession(event, {
      user: {
        id: user.id,
        email: user.email,
      },
    });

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
