export const isUniqueDriveNameError = (error: unknown): boolean => {
  let current: unknown = error;

  while (typeof current === "object" && current !== null) {
    if (
      "code" in current &&
      current.code === "23505" &&
      "constraint" in current &&
      current.constraint === "drives_owner_name_unique"
    ) {
      return true;
    }

    current = "cause" in current ? current.cause : undefined;
  }

  return false;
};
