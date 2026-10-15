import { createFileSchema, MAX_TEXT_BYTES } from "#shared/schemas/files";
import { createFile } from "../../../../modules/files/files.service";

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  await createFile(
    ownerId,
    driveId,
    await readFileJson(event, createFileSchema, 6 * MAX_TEXT_BYTES + 4096),
  );
  setResponseStatus(event, 201);
  return { success: true };
});
