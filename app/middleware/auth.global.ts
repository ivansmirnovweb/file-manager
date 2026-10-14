export default defineNuxtRouteMiddleware(async (to) => {
  const isRoot = to.path === "/";
  const isWorkspace = to.path === "/app" || to.path.startsWith("/app/");
  const isAuthPage = to.path === "/sign-in" || to.path === "/sign-up";

  if (!to.matched.length || (!isRoot && !isWorkspace && !isAuthPage)) {
    return;
  }

  const { ready, loggedIn, fetch: refreshSession } = useUserSession();

  if (!ready.value) {
    await refreshSession();
  }

  if (isRoot) {
    return navigateTo(loggedIn.value ? "/app" : "/sign-in", {
      replace: true,
      redirectCode: 302,
    });
  }

  if (isWorkspace && !loggedIn.value) {
    return navigateTo("/sign-in", { replace: true, redirectCode: 302 });
  }

  if (isAuthPage && loggedIn.value) {
    return navigateTo("/app", { replace: true, redirectCode: 302 });
  }
});
