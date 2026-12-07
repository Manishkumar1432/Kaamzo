import "dotenv/config";
import { createApp } from "./app";
import { connectDatabase } from "./config/database";

async function start(): Promise<void> {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  await connectDatabase();
  const app = createApp();
  const port = Number(process.env.PORT || 4000);
  app.listen(port, "0.0.0.0", () => console.log(`API listening on port ${port}`));
}

start().catch((error: unknown) => {
  console.error("API startup failed", error);
  process.exitCode = 1;
});
