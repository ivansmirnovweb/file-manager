import { createFileSchema } from "#shared/schemas/files";
import { createFile } from "#server/modules/files/files.service";
import { MAX_TEXT_JSON_BODY_BYTES } from "#server/utils/fileRequestBody";

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  const file = await readFileJson(
    event,
    createFileSchema,
    MAX_TEXT_JSON_BODY_BYTES,
  );

  await createFile(ownerId, driveId, file);

  setResponseStatus(event, 201);

  return { success: true };
});
