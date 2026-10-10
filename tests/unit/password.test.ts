import {
  hashUserPassword,
  verifyUserPassword,
} from "../../server/utils/password";

describe("password hashing", () => {
  it("uses an Argon2id hash that verifies only the original password", async () => {
    const hash = await hashUserPassword("a-safe-password");
    expect(hash).toContain("$argon2id$");
    await expect(verifyUserPassword(hash, "a-safe-password")).resolves.toBe(
      true,
    );
    await expect(verifyUserPassword(hash, "another-password")).resolves.toBe(
      false,
    );
  });
});
