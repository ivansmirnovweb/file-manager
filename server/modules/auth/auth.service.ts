import type { SignInInput, SignUpInput } from "#shared/schemas/auth";

import {
  createUser,
  findUserByEmail,
  recordAuthEvent,
} from "./auth.repository";
import { isUniqueEmailError } from "./helpers/isUniqueEmailError";
import { hashUserPassword } from "./helpers/hashUserPassword";
import {
  dummyPasswordHash,
  verifyUserPassword,
} from "./helpers/verifyUserPassword";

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

    // eslint-disable-next-line preserve-caught-error
    throw new Error("Could not save account");
  }
};

export const signInUser = async (data: SignInInput) => {
  const user = await findUserByEmail(data.email);

  const isValidPassword = await verifyUserPassword(
    user?.passwordHash ?? dummyPasswordHash,
    data.password,
  );

  if (!user || !isValidPassword) {
    throw new InvalidCredentialsError();
  }

  await recordAuthEvent(user.id, "sign_in");

  return {
    id: user.id,
    email: user.email,
  };
};

export const recordSignOut = (userId: string) =>
  recordAuthEvent(userId, "sign_out");
