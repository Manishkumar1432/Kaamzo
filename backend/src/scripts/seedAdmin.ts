import "../config/env";
import { connectDatabase } from "../config/database";
import { AdminAccount, User } from "../models";
import { copyLegacyAdminAccounts } from "../services/adminMigration";

async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new Error("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters");
  }
  await connectDatabase();
  try {
    await copyLegacyAdminAccounts();
    const [existingAdmin, existingUser] = await Promise.all([
      AdminAccount.findOne({ email }),
      User.findOne({ email }),
    ]);
    if (existingAdmin || existingUser) throw new Error("ADMIN_EMAIL is already in use");
    const admin = new AdminAccount({ email, passwordHash: "pending", name: "Administrator", phone: "0000000000" });
    await admin.setPassword(password);
    await admin.save();
    console.log("Created admin account in the AdminAccounts collection.");
  } finally {
    await AdminAccount.db.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
