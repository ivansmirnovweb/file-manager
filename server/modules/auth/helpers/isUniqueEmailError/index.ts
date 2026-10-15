export const isUniqueEmailError = (error: unknown): boolean => {
  let current: unknown = error;

  for (let depth = 0; depth < 5; depth++) {
    if (!current || typeof current !== "object") {
      return false;
    }

    const dbError = current as {
      code?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };

    if (
      dbError.code === "23505" &&
      dbError.constraint === "users_email_unique"
    ) {
      return true;
    }

    current = dbError.cause;
  }

  return false;
};
