import { signUpSchema } from "#shared/schemas/auth";

import {
  EmailAlreadyExistsError,
  signUpUser,
} from "../../modules/auth/auth.service";

export default defineEventHandler(async (event) => {
  const data = await readValidatedBody(event, (body) => {
    const result = signUpSchema.safeParse(body);

    if (!result.success) {
      throw createError({
        statusCode: 400,
        statusMessage: "Invalid registration data",
      });
    }

    return result.data;
  });

  try {
    const user = await signUpUser(data);

    await replaceUserSession(event, {
      user: {
        id: user.id,
        email: user.email,
      },
    });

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
