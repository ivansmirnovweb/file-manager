import type { SignInInput, SignUpInput } from "#shared/schemas/auth";
import { httpClient } from "@/lib/api";

export const postSignIn = (data: SignInInput) =>
  httpClient("/auth/sign-in", {
    method: "POST",
    body: data,
  });

export const postSignUp = (data: SignUpInput) =>
  httpClient("/auth/sign-up", {
    method: "POST",
    body: data,
  });

export const postSignOut = () =>
  httpClient("/auth/sign-out", {
    method: "POST",
  });
