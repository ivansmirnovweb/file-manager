import { listUserDrives } from "#server/modules/drives/drives.service";

export default defineEventHandler(async (event) => {
  const { user } = await requireUserSession(event);

  setHeader(event, "Cache-Control", "no-store");

  return listUserDrives(user.id);
});
