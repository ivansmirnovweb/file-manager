import { z } from "zod";

import {
  deleteUserDrive,
  DriveNotFoundError,
} from "#server/modules/drives/drives.service";

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event);
  assertFileMutationOrigin(event);

  const { id } = await getValidatedRouterParams(event, (params) =>
    parseInput(z.object({ id: z.uuid() }), params, {
      statusMessage: "Invalid drive ID",
    }),
  );

  try {
    await deleteUserDrive(id, user.id);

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
