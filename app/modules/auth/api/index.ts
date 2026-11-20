import type { SignInInput, SignUpInput } from "#shared/schemas/auth";
import { httpClient } from "@/lib/api";

const headers = { "X-Auth-Request": "1" };

export const postSignIn = (data: SignInInput) =>
  httpClient("/auth/sign-in", {
    method: "POST",
    headers,
    body: data,
  });

export const postSignUp = (data: SignUpInput) =>
  httpClient("/auth/sign-up", {
    method: "POST",
    headers,
    body: data,
  });

export const postSignOut = () =>
  httpClient("/auth/sign-out", {
    method: "POST",
    headers,
  });
