import { readFileContent } from "#server/modules/files/files.service";

export default defineFileHandler(async (_event, { ownerId, driveId, fileId }) =>
  readFileContent(ownerId, driveId, fileId),
);
