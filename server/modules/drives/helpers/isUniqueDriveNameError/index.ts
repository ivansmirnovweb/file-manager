import { getPostgresError } from "../../../../database/helpers/postgresError";

export const isUniqueDriveNameError = (error: unknown): boolean => {
  const postgres = getPostgresError(error);
  return (
    postgres?.code === "23505" &&
    postgres.constraint === "drives_owner_name_unique"
  );
};
