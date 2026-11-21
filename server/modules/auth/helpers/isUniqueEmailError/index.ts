import { getPostgresError } from "../../../../database/helpers/postgresError";

export const isUniqueEmailError = (error: unknown): boolean => {
  const postgres = getPostgresError(error);
  return (
    postgres?.code === "23505" && postgres.constraint === "users_email_unique"
  );
};
