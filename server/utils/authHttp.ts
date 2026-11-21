import type { z } from "zod";

type AuthEvent = Parameters<typeof getHeader>[0];

const AUTH_BODY_BYTES = 4 * 1024;
const ATTEMPT_WINDOW_MS = 60_000;
const ATTEMPTS_PER_ADDRESS = 15;
const ATTEMPTS_PER_PROCESS = 120;

let windowEndsAt = 0;
let totalAttempts = 0;
const attemptsByAddress = new Map<string, number>();

export const requireAuthMutation = (event: AuthEvent) => {
  setHeader(event, "Cache-Control", "no-store");
  const fetchSite = getHeader(event, "sec-fetch-site");
  if (
    getHeader(event, "x-auth-request") !== "1" ||
    (fetchSite && fetchSite !== "same-origin")
  ) {
    throw createError({ statusCode: 403, statusMessage: "Forbidden" });
  }
};

export const readCredentials = async <T>(
  event: AuthEvent,
  schema: z.ZodType<T>,
  statusMessage: string,
) => {
  requireAuthMutation(event);
  const contentType = getHeader(event, "content-type")?.split(";")[0];
  if (contentType?.trim().toLowerCase() !== "application/json") {
    throw createError({
      statusCode: 415,
      statusMessage: "Expected application/json",
    });
  }

  const data = await readLimitedJson(event, schema, AUTH_BODY_BYTES, {
    statusMessage,
  });

  const now = Date.now();
  if (now >= windowEndsAt) {
    windowEndsAt = now + ATTEMPT_WINDOW_MS;
    totalAttempts = 0;
    attemptsByAddress.clear();
  }

  const address = event.node.req.socket.remoteAddress ?? "unknown";
  const attempts = attemptsByAddress.get(address) ?? 0;
  if (
    attempts >= ATTEMPTS_PER_ADDRESS ||
    totalAttempts >= ATTEMPTS_PER_PROCESS
  ) {
    setHeader(event, "Retry-After", Math.ceil((windowEndsAt - now) / 1000));
    throw createError({ statusCode: 429, statusMessage: "Too many attempts" });
  }

  attemptsByAddress.set(address, attempts + 1);
  totalAttempts++;
  return data;
};
