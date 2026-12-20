import { AdminAccount, User } from "../models";

export async function copyLegacyAdminAccounts(): Promise<number> {
  const legacyAccounts = await User.find({ role: "admin" })
    .select("+passwordHash +resetTokenHash +resetTokenExpiresAt");
  let copied = 0;

  for (const legacy of legacyAccounts) {
    const email = legacy.get("email");
    if (typeof email !== "string") throw new Error("A legacy admin account has no valid email");

    const existingById = await AdminAccount.findById(legacy._id).select("email");
    if (existingById) {
      if (existingById.get("email") !== email) throw new Error("A legacy admin account conflicts with an existing admin account");
      continue;
    }
    if (await AdminAccount.exists({ email })) {
      throw new Error("A legacy admin email conflicts with an existing admin account");
    }

    await AdminAccount.create({
      _id: legacy._id,
      name: legacy.get("name"),
      email,
      phone: legacy.get("phone"),
      passwordHash: legacy.get("passwordHash"),
      isActive: legacy.get("isActive"),
      passwordChangedAt: legacy.get("passwordChangedAt"),
      resetTokenHash: legacy.get("resetTokenHash"),
      resetTokenExpiresAt: legacy.get("resetTokenExpiresAt"),
      createdAt: legacy.get("createdAt"),
      updatedAt: legacy.get("updatedAt"),
    });
    copied += 1;
  }

  return copied;
}
