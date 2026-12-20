import { Server as HttpServer } from "node:http";
import jwt from "jsonwebtoken";
import { Server, type Socket } from "socket.io";
import { AdminAccount, Role, User } from "./models";

class RealtimeAuthError extends Error {}

let socketServer: Server | undefined;

function isRole(value: unknown): value is Role {
  return value === "customer" || value === "provider" || value === "admin";
}

async function authenticateSocket(socket: Socket): Promise<void> {
  const token: unknown = socket.handshake.auth?.token;
  const secret = process.env.JWT_SECRET;
  if (typeof token !== "string" || !secret) throw new RealtimeAuthError("Invalid or missing authentication token");

  let payload: jwt.JwtPayload | string;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    throw new RealtimeAuthError("Invalid or expired authentication token");
  }
  if (typeof payload === "string" || typeof payload.sub !== "string" || !isRole(payload.role)) {
    throw new RealtimeAuthError("Invalid authentication token");
  }

  const user = payload.role === "admin"
    ? await AdminAccount.findById(payload.sub).select("_id isActive passwordChangedAt")
    : await User.findById(payload.sub).select("_id isActive passwordChangedAt");
  if (!user || !user.get("isActive")) throw new RealtimeAuthError("Account is unavailable");
  const changedAt = user.get("passwordChangedAt") as Date | null;
  if (changedAt && typeof payload.iat === "number" && payload.iat * 1000 < changedAt.getTime()) {
    throw new RealtimeAuthError("Session expired");
  }

  socket.data.userId = payload.sub;
}

export function initializeRealtime(server: HttpServer): void {
  if (socketServer) throw new Error("Realtime server is already initialized");
  const origins = (process.env.CLIENT_ORIGIN || "*").split(",").map((origin) => origin.trim());
  const io = new Server(server, { cors: { origin: origins.includes("*") ? true : origins } });
  socketServer = io;

  io.use((socket, next) => {
    void authenticateSocket(socket).then(
      () => next(),
      (error: unknown) => {
        if (error instanceof RealtimeAuthError) {
          next(new Error(error.message));
          return;
        }
        console.error("Could not authenticate realtime connection", error);
        next(new Error("Could not authenticate realtime connection"));
      },
    );
  });

  io.on("connection", (socket) => {
    void socket.join(`user:${socket.data.userId}`);
  });
}

export function emitBookingStatusToCustomer(
  customerId: string,
  bookingId: string,
  status: string,
): void {
  if (!socketServer) throw new Error("Realtime server is not initialized");
  socketServer.to(`user:${customerId}`).emit("booking:status", { bookingId, status });
}
