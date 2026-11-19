import { z } from "zod";
import { directoryQuerySchema, fileNameSchema } from "#shared/schemas/files";
import { uploadFile } from "../../../../modules/files/files.service";

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  const { parentId, name } = await getValidatedQuery(event, (query) =>
    parseInput(directoryQuerySchema.extend({ name: fileNameSchema }), query),
  );
  const bytes = await readLimitedFileBody(event);
  // The raw body avoids buffering multipart fields or trusting a client file path.
  parseInput(
    z.literal("application/octet-stream"),
    getHeader(event, "content-type"),
  );
  await uploadFile(ownerId, driveId, parentId, name, bytes);
  setResponseStatus(event, 201);
  return { success: true };
});
