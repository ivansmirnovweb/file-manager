import { archiveFileSchema } from "#shared/schemas/files";
import { archiveFile } from "../../../../../modules/files/files.service";

export default defineFileHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { name } = await readFileJson(event, archiveFileSchema);
    await archiveFile(ownerId, driveId, fileId, name);
    setResponseStatus(event, 201);
    return { success: true };
  },
);
