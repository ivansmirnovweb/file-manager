import { z } from "zod";
import { deleteFile } from "../../../../../modules/files/files.service";

export default defineFilesHandler(
  async (event, { ownerId, driveId, fileId }) => {
    await deleteFile(ownerId, driveId, parseFileInput(z.uuid(), fileId));
    setResponseStatus(event, 204);
  },
);
