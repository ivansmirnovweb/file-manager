import { credentialsSchema } from "../../server/validation/auth";
import { storagePathSchema } from "../../server/validation/file";

describe("input validation", () => {
  it("normalizes email and requires a strong enough password", () => {
    expect(
      credentialsSchema.parse({
        email: "USER@EXAMPLE.COM",
        password: "a-safe-password",
      }).email,
    ).toBe("user@example.com");
    expect(
      credentialsSchema.safeParse({ email: "nope", password: "short" }).success,
    ).toBe(false);
  });

  it("accepts only relative storage paths", () => {
    expect(storagePathSchema.safeParse("documents/report.pdf").success).toBe(
      true,
    );
    expect(storagePathSchema.safeParse("../secret.txt").success).toBe(false);
    expect(storagePathSchema.safeParse("C:/secret.txt").success).toBe(false);
  });
});
