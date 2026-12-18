import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import * as SecureStore from "expo-secure-store";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import api from "../services/api";
import type { Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, BookingCard, styles } from "./shared";

export function BookingsScreen() {
  const request = useRequest<Booking[]>("/bookings");
  const [realtimeError, setRealtimeError] = useState("");
  const [socket, setSocket] = useState<Socket | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  useFocusEffect(useCallback(() => {
    void request.reload(true);
    if (realtimeConnected) return;
    const refreshInterval = setInterval(() => { void request.reload(true); }, 5000);
    return () => clearInterval(refreshInterval);
  }, [realtimeConnected, request.reload]));
  useEffect(() => {
    let active = true;
    let connection: Socket | undefined;
    async function connectRealtime() {
      const token = await SecureStore.getItemAsync("kaamzo_token");
      if (!token || !active) return;
      const baseURL = api.defaults.baseURL;
      if (!baseURL) throw new Error("API URL is not configured");
      connection = io(new URL(baseURL).origin, { auth: { token } });
      setSocket(connection);
      connection.on("connect", () => {
        if (active) {
          setRealtimeConnected(true);
          setRealtimeError("");
          void request.reload(true);
        }
      });
      connection.on("connect_error", () => {
        if (active) {
          setRealtimeConnected(false);
          setRealtimeError("Live updates are unavailable. Checking request status periodically.");
        }
      });
      connection.on("disconnect", () => { if (active) setRealtimeConnected(false); });
      connection.on("booking:status", (event: { bookingId: string; status: string }) => {
        if (active && event.status === "In Progress") void request.reload(true);
      });
    }
    void connectRealtime().catch((error: unknown) => {
      console.error("Could not start live booking updates", error);
      if (active) setRealtimeError("Could not start live updates. Refresh to check the latest request status.");
    });
    return () => {
      active = false;
      connection?.disconnect();
    };
  }, [request.reload]);
  return (
    <Page>
      <TopHeader eyebrow="Your service activity" title="My requests" detail="Track each request from review through completion." />
      <ErrorBanner message={request.error || realtimeError} retry={() => { void request.reload(true); socket?.connect(); }} />
      {request.loading ? <LoadingState /> : request.data?.length
        ? request.data.map((booking) => <BookingCard key={booking.id} booking={booking} allowCancel onChanged={() => void request.reload(true)} />)
        : <EmptyState title="No service requests" body="New booking requests will show up here." />}
    </Page>
  );
}
