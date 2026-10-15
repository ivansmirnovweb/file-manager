import { z } from "zod";

import {
  deleteUserDrive,
  DriveNotFoundError,
} from "../../modules/drives/drives.service";

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event);
  assertFileMutationOrigin(event);

  const result = z.uuid().safeParse(getRouterParam(event, "id"));

  if (!result.success) {
    throw createError({
      statusCode: 400,
      statusMessage: "Invalid drive ID",
    });
  }

  try {
    await deleteUserDrive(result.data, user.id);

    setResponseStatus(event, 204);
  } catch (error) {
    if (error instanceof DriveNotFoundError) {
      throw createError({
        statusCode: 404,
        statusMessage: "Drive not found",
      });
    }

    throw error;
  }
});
