import { createFileSchema, MAX_TEXT_BYTES } from "#shared/schemas/files";
import { createFile } from "#server/modules/files/files.service";

// JSON-экранирование может увеличить размер текста в 6 раз.
// Ещё 4 КиБ оставляем для имени, типа, parentId и структуры JSON.
const MAX_CREATE_FILE_BODY_BYTES = 6 * MAX_TEXT_BYTES + 4 * 1024;

export default defineFilesHandler(async (event, { ownerId, driveId }) => {
  const file = await readFileJson(
    event,
    createFileSchema,
    MAX_CREATE_FILE_BODY_BYTES,
  );

  await createFile(ownerId, driveId, file);

  setResponseStatus(event, 201);

  return { success: true };
});
