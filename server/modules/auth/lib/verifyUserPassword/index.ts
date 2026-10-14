import argon2 from "argon2";

export function verifyUserPassword(passwordHash: string, password: string) {
  return argon2.verify(passwordHash, password);
}
