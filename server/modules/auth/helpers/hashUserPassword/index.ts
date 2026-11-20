import argon2 from "argon2";

const options: argon2.HashOptions = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

export function hashUserPassword(password: string) {
  return argon2.hash(password, options);
}
