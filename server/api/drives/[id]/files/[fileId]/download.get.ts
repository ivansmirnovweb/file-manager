import { create } from "content-disposition";
import { downloadFile } from "../../../../../modules/files/files.service";

export default defineFileHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { bytes, name } = await downloadFile(ownerId, driveId, fileId);
    setHeader(event, "Content-Type", "application/octet-stream");
    setHeader(event, "Content-Length", bytes.length);
    setHeader(
      event,
      "Content-Disposition",
      create(name, { type: "attachment", fallback: "download" }),
    );
    return bytes;
  },
);
