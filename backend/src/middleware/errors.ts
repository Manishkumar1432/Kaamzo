import { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Endpoint not found" });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) });
    return;
  }
  if (error?.code === 11000) {
    res.status(409).json({ error: "A record with that value already exists" });
    return;
  }
  if (error?.name === "CastError") {
    res.status(400).json({ error: "Invalid identifier" });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "An unexpected server error occurred" });
};
