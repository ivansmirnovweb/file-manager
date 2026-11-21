import { create as createContentDisposition } from "content-disposition";
import { downloadFile } from "#server/modules/files/files.service";

export default defineFileHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { bytes, name } = await downloadFile(ownerId, driveId, fileId);
    const contentDisposition = createContentDisposition(name, {
      type: "attachment",
      fallback: "download",
    });

    setHeader(event, "Content-Type", "application/octet-stream");
    setHeader(event, "Content-Length", bytes.length);
    setHeader(event, "Content-Disposition", contentDisposition);

    return bytes;
  },
);
