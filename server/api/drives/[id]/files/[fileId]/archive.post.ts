import { z } from "zod";
import { archiveFileSchema } from "#shared/schemas/files";
import { archiveFile } from "../../../../../modules/files/files.service";

export default defineFilesHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { name } = await readFileJson(event, archiveFileSchema);
    await archiveFile(ownerId, driveId, parseFileInput(z.uuid(), fileId), name);
    setResponseStatus(event, 201);
    return { success: true };
  },
);
