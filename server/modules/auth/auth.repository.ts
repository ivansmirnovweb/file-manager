import { eq } from "drizzle-orm";

import { db } from "../../database";
import { users } from "../../database/schema";

type CreateUserInput = Pick<
  typeof users.$inferInsert,
  "email" | "passwordHash"
>;

export const createUser = async ({ email, passwordHash }: CreateUserInput) => {
  const [user] = await db
    .insert(users)
    .values({ email, passwordHash })
    .returning({ id: users.id, email: users.email });

  if (!user) {
    throw new Error("Failed to create user");
  }

  return user;
};

export const findUserByEmail = async (email: string) => {
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return user;
};
