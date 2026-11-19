import { extractFileSchema } from "#shared/schemas/files";
import { extractFile } from "../../../../../modules/files/files.service";

export default defineFileHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { name } = await readFileJson(event, extractFileSchema);
    await extractFile(ownerId, driveId, fileId, name);
    setResponseStatus(event, 201);
    return { success: true };
  },
);
