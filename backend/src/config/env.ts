import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const workingDirectory = process.cwd();
const candidates = path.basename(workingDirectory).toLowerCase() === "backend"
  ? [path.resolve(workingDirectory, "..", ".env"), path.resolve(workingDirectory, ".env")]
  : [path.resolve(workingDirectory, ".env"), path.resolve(workingDirectory, "backend", ".env")];
const envPath = candidates.find((candidate) => existsSync(candidate));

if (envPath) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config();
}
