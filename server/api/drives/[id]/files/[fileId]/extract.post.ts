import { z } from "zod";
import { extractFileSchema } from "#shared/schemas/files";
import { extractFile } from "../../../../../modules/files/files.service";

export default defineFilesHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { name } = await readFileJson(event, extractFileSchema);
    await extractFile(ownerId, driveId, parseFileInput(z.uuid(), fileId), name);
    setResponseStatus(event, 201);
    return { success: true };
  },
);
