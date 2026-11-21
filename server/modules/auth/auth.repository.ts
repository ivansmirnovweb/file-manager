import { eq } from "drizzle-orm";

import { db } from "../../database";
import { authEvents, users } from "../../database/schema";

type CreateUserInput = Pick<
  typeof users.$inferInsert,
  "email" | "passwordHash"
>;

type AuthAction = (typeof authEvents.$inferInsert)["action"];

export const createUser = ({ email, passwordHash }: CreateUserInput) =>
  db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email, passwordHash })
      .returning({ id: users.id, email: users.email });

    if (!user) {
      throw new Error("Failed to create user");
    }

    await tx.insert(authEvents).values({ userId: user.id, action: "sign_up" });
    return user;
  });

export const recordAuthEvent = (userId: string, action: AuthAction) =>
  db.insert(authEvents).values({ userId, action });

export const findUserByEmail = async (email: string) => {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return user;
};
