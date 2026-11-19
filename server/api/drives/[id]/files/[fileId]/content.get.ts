import { readFileContent } from "../../../../../modules/files/files.service";

export default defineFileHandler(async (_event, { ownerId, driveId, fileId }) =>
  readFileContent(ownerId, driveId, fileId),
);
