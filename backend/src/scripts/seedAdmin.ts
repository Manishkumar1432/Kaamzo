import "../config/env";
import { connectDatabase } from "../config/database";
import { User } from "../models";

async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new Error("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters");
  }
  await connectDatabase();
  const existing = await User.findOne({ email });
  if (existing) throw new Error("An account already uses ADMIN_EMAIL");
  const user = new User({ email, passwordHash: "pending", name: "Administrator", phone: "0000000000", role: "admin" });
  await user.setPassword(password);
  await user.save();
  console.log(`Created admin account: ${email}`);
  await User.db.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
