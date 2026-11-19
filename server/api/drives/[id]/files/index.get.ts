import { directoryQuerySchema } from "#shared/schemas/files";
import { listDirectory } from "../../../../modules/files/files.service";

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  const { parentId } = await getValidatedQuery(event, (query) =>
    parseInput(directoryQuerySchema, query),
  );
  return listDirectory(ownerId, driveId, parentId);
});
