import { deleteFile } from "../../../../../modules/files/files.service";

export default defineFileHandler(
  async (event, { ownerId, driveId, fileId }) => {
    await deleteFile(ownerId, driveId, fileId);
    setResponseStatus(event, 204);
  },
);
