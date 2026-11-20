import argon2 from "argon2";

export const dummyPasswordHash =
  "$argon2id$v=19$m=19456,t=2,p=1$Rl2Rd2dqnyA/MolKPviu0g$D04iyotQi+a1FoakKiV/cCbzMBuBIskoMQHCPrDJl6Y";

export function verifyUserPassword(passwordHash: string, password: string) {
  return argon2.verify(passwordHash, password);
}
