export default defineEventHandler(async (event) => {
  setHeader(event, "Cache-Control", "no-store");

  const session = await requireUserSession(event);

  return {
    user: session.user,
  };
});
