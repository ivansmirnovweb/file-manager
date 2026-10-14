export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");

  await clearUserSession(event);

  return {
    success: true,
  };
});
