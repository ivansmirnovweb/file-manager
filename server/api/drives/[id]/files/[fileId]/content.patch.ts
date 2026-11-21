import { updateFileContentSchema } from "#shared/schemas/files";
import { updateFileContent } from "#server/modules/files/files.service";
import { MAX_TEXT_JSON_BODY_BYTES } from "#server/utils/fileRequestBody";

export default defineFileHandler(
  async (event, { ownerId, driveId, fileId }) => {
    const input = await readFileJson(
      event,
      updateFileContentSchema,
      MAX_TEXT_JSON_BODY_BYTES,
    );

    return updateFileContent(ownerId, driveId, fileId, input);
  },
);
