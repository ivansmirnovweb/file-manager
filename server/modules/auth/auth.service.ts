import type { SignInInput, SignUpInput } from "#shared/schemas/auth";
import { isUniqueEmailError } from "./lib/isUniqueEmailError";

import { createUser, findUserByEmail } from "./auth.repository";
import { hashUserPassword } from "./lib/hashUserPassword";
import { verifyUserPassword } from "./lib/verifyUserPassword";

export class EmailAlreadyExistsError extends Error {
  constructor() {
    super("Email already exists");
    this.name = "EmailAlreadyExistsError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("Invalid credentials");
    this.name = "InvalidCredentialsError";
  }
}

export const signUpUser = async (data: SignUpInput) => {
  const passwordHash = await hashUserPassword(data.password);

  try {
    return await createUser({
      email: data.email,
      passwordHash,
    });
  } catch (error) {
    if (isUniqueEmailError(error)) {
      throw new EmailAlreadyExistsError();
    }

    throw error;
  }
};

export const signInUser = async (data: SignInInput) => {
  const user = await findUserByEmail(data.email);

  if (!user) {
    throw new Error("Неверный email или пароль");
  }

  const passwordHash = user.passwordHash;
  const isValidPassword = await verifyUserPassword(passwordHash, data.password);

  if (!user || !isValidPassword) {
    throw new InvalidCredentialsError();
  }

  return {
    id: user.id,
    email: user.email,
  };
};
