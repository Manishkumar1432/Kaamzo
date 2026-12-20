import { createServer } from "node:http";
import "./config/env";
import { createApp } from "./app";
import { connectDatabase } from "./config/database";
import { initializeRealtime } from "./realtime";
import { copyLegacyAdminAccounts } from "./services/adminMigration";

async function start(): Promise<void> {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  await connectDatabase();
  const copiedAdmins = await copyLegacyAdminAccounts();
  if (copiedAdmins) console.log(`Copied ${copiedAdmins} legacy admin account(s) to AdminAccounts; original records were retained.`);
  const app = createApp();
  const server = createServer(app);
  initializeRealtime(server);
  const port = Number(process.env.PORT || 4000);
  server.listen(port, "0.0.0.0", () => console.log(`API listening on port ${port}`));
}

start().catch((error: unknown) => {
  console.error("API startup failed", error);
  process.exitCode = 1;
});
