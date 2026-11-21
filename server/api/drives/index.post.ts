import { createDriveSchema } from "#shared/schemas/drives";

import {
  createUserDrive,
  DriveAlreadyExistsError,
} from "#server/modules/drives/drives.service";

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event);
  assertFileMutationOrigin(event);

  const data = await readValidatedBody(event, (body) =>
    parseInput(createDriveSchema, body, {
      statusMessage: "Invalid drive data",
    }),
  );

  try {
    const drive = await createUserDrive(user.id, data);

    setResponseStatus(event, 201);

    return drive;
  } catch (error) {
    if (error instanceof DriveAlreadyExistsError) {
      throw createError({
        statusCode: 409,
        statusMessage: "Drive already exists",
      });
    }

    throw error;
  }
});
