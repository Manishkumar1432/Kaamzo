import "../config/env";
import { connectDatabase } from "../config/database";
import { AdminAccount, User } from "../models";
import { copyLegacyAdminAccounts } from "../services/adminMigration";

async function main(): Promise<void> {
  await connectDatabase();
  try {
    const copied = await copyLegacyAdminAccounts();
    const [adminAccountCount, legacyUserCount] = await Promise.all([
      AdminAccount.countDocuments(),
      User.countDocuments({ role: "admin" }),
    ]);
    console.log(`Copied ${copied} admin record(s). AdminAccounts: ${adminAccountCount}; legacy Users retained: ${legacyUserCount}.`);
  } finally {
    await AdminAccount.db.close();
  }
}

main().catch((error: unknown) => {
  console.error("Admin data copy failed", error);
  process.exitCode = 1;
});
