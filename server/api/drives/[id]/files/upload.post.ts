import { z } from "zod";
import { directoryQuerySchema, fileNameSchema } from "#shared/schemas/files";
import { uploadFile } from "#server/modules/files/files.service";

const uploadQuerySchema = directoryQuerySchema.extend({ name: fileNameSchema });

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  const { parentId, name } = await getValidatedQuery(event, (query) =>
    parseInput(uploadQuerySchema, query),
  );
  parseInput(
    z.literal("application/octet-stream"),
    getHeader(event, "content-type"),
  );

  const bytes = await readLimitedFileBody(event);
  await uploadFile(ownerId, driveId, parentId, name, bytes);

  setResponseStatus(event, 201);
  return { success: true };
});
