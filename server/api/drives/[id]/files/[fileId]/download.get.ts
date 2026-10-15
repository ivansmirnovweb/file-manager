import { z } from "zod";
import { downloadFile } from "../../../../../modules/files/files.service";

export default defineFilesHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const { bytes, name } = await downloadFile(
      ownerId,
      driveId,
      parseFileInput(z.uuid(), fileId),
    );
    const encoded = encodeURIComponent(name).replace(
      /['()*]/gu,
      (value) => `%${value.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    setHeader(event, "Content-Type", "application/octet-stream");
    setHeader(event, "Content-Length", bytes.length);
    setHeader(
      event,
      "Content-Disposition",
      `attachment; filename="download"; filename*=UTF-8''${encoded}`,
    );
    return bytes;
  },
);
