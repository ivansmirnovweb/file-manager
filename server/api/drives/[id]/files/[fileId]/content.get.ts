import { z } from "zod";
import { readFileContent } from "../../../../../modules/files/files.service";

export default defineFilesHandler(
  async (_event, { ownerId, driveId, fileId }) =>
    readFileContent(ownerId, driveId, parseFileInput(z.uuid(), fileId)),
);
