import * as argon2 from "argon2";

const options: argon2.HashOptions = {
  type: 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashUserPassword(password: string) {
  return argon2.hash(password, options);
}

export function verifyUserPassword(passwordHash: string, password: string) {
  return argon2.verify(passwordHash, password);
}
