import { recordSignOut } from "../modules/auth/auth.service";

export default defineNitroPlugin(() => {
  sessionHooks.hook("clear", async ({ user }, event) => {
    requireAuthMutation(event);
    if (!user) return;

    try {
      await recordSignOut(user.id);
    } catch {
      console.error("[auth] Could not record sign-out");
    }
  });
});
