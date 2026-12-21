import express from "express";
import path from "node:path";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { errorHandler, notFound } from "./middleware/errors";
import { routers } from "./routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  const appMaterials = path.resolve(__dirname, "../../App_Marerial");
  app.use("/App_Marerial", express.static(appMaterials));
  app.use("/privacy-policy", express.static(path.join(appMaterials, "privicy_policy")));
  const origins = (process.env.CLIENT_ORIGIN || "*").split(",").map((origin) => origin.trim());
  app.use(cors({ origin: origins.includes("*") ? true : origins }));
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/auth", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, res) => {
      res.status(429).json({ error: "Too many authentication requests. Please wait 15 minutes and try again." });
    },
  }));
  app.get("/api/health", (_req, res) => {
    const mongoose = require("mongoose") as typeof import("mongoose");
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? "ok" : "database_unavailable" });
  });
  app.use("/api/auth", routers.auth);
  app.use("/api/categories", routers.categories);
  app.use("/api/bookings", routers.bookings);
  app.use("/api/admin", routers.admin);
  app.use("/api/messages", routers.messages);
  app.use("/api/notifications", routers.notifications);
  app.use("/api/payments", routers.payments);
  app.use("/api/uploads", routers.uploads);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
