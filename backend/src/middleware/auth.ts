import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AdminAccount, Role, User } from "../models";

declare global {
  namespace Express {
    interface Request {
      auth?: { id: string; role: Role; issuedAt?: number };
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error("JWT_SECRET is not configured");
    const payload = jwt.verify(token, secret) as jwt.JwtPayload;
    if (typeof payload.sub !== "string" || !["customer", "provider", "admin"].includes(String(payload.role))) {
      res.status(401).json({ error: "Invalid authentication token" });
      return;
    }
    req.auth = { id: payload.sub, role: payload.role as Role, issuedAt: typeof payload.iat === "number" ? payload.iat : undefined };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired authentication token" });
  }
}

export function allowRoles(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      res.status(403).json({ error: "You are not authorized to perform this action" });
      return;
    }
    next();
  };
}

export function activeAccount(req: Request, res: Response, next: NextFunction): void {
  const account = req.auth?.role === "admin"
    ? AdminAccount.findById(req.auth.id).select("_id isActive passwordChangedAt")
    : User.findById(req.auth?.id).select("_id isActive passwordChangedAt");
  void account.then((user) => {
    if (!user || !user.get("isActive")) {
      res.status(401).json({ error: "Account is unavailable" });
      return;
    }
    const changedAt = user.get("passwordChangedAt") as Date | null;
    if (changedAt && req.auth?.issuedAt && req.auth.issuedAt * 1000 < changedAt.getTime()) {
      res.status(401).json({ error: "Session expired. Please sign in again." });
      return;
    }
    next();
  }).catch(next);
}
