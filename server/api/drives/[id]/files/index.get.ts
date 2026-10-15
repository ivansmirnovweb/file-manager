import { directoryQuerySchema } from "#shared/schemas/files";
import { listDirectory } from "../../../../modules/files/files.service";

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  const { parentId } = parseFileInput(directoryQuerySchema, getQuery(event));
  return listDirectory(ownerId, driveId, parentId);
});
