import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { NavigationProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import * as SecureStore from "expo-secure-store";
import { io } from "socket.io-client";
import type { Socket } from "socket.io-client";
import { Ionicons } from "@expo/vector-icons";
import { Button, Card, Chip, SegmentedButtons, Text, useTheme } from "react-native-paper";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import api from "../services/api";
import type { Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, BookingCard, styles } from "./shared";

type RequestFilter = "all" | "active" | "completed";

export function BookingsScreen() {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const theme = useTheme();
  const isStackScreen = useRoute().name === "MyRequests";
  const request = useRequest<Booking[]>("/bookings");
  const [realtimeError, setRealtimeError] = useState("");
  const [socket, setSocket] = useState<Socket | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [filter, setFilter] = useState<RequestFilter>("all");
  const allBookings = request.data || [];
  const activeCount = allBookings.filter((booking) => !["Completed", "Cancelled"].includes(booking.status)).length;
  const completedCount = allBookings.filter((booking) => booking.status === "Completed").length;
  const visibleBookings = allBookings.filter((booking) => {
    if (filter === "active") return !["Completed", "Cancelled"].includes(booking.status);
    if (filter === "completed") return booking.status === "Completed";
    return true;
  });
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
        if (active) void request.reload(true);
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
      {isStackScreen ? <Button icon="arrow-left" onPress={() => navigation.goBack()} style={{ alignSelf: "flex-start" }}>Back</Button> : null}
      <View style={styles.between}>
        <View style={{ flex: 1 }}>
          <TopHeader eyebrow="Your service activity" title="My requests" detail="Follow every booking from review to completion." />
        </View>
        <Button compact icon="refresh" loading={request.refreshing} onPress={() => void request.reload(true)}>Refresh</Button>
      </View>
      <Card style={{ borderRadius: 22, backgroundColor: theme.colors.primary, elevation: 3 }}>
        <Card.Content style={{ gap: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.16)" }}>
              <Ionicons name="receipt-outline" size={24} color={theme.colors.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="titleMedium" style={{ color: theme.colors.onPrimary, fontWeight: "700" }}>Request overview</Text>
              <Text style={{ color: "#DBEAFE" }}>Your home services at a glance</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Ionicons name={realtimeConnected ? "radio-outline" : "time-outline"} size={18} color="#DBEAFE" />
              <Text variant="labelSmall" style={{ color: "#DBEAFE" }}>{realtimeConnected ? "Live" : "Auto refresh"}</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {[
              { label: "Total", value: allBookings.length },
              { label: "Active", value: activeCount },
              { label: "Completed", value: completedCount },
            ].map((item) => (
              <View key={item.label} style={{ flex: 1, padding: 10, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.12)" }}>
                <Text variant="titleLarge" style={{ color: theme.colors.onPrimary, fontWeight: "800" }}>{item.value}</Text>
                <Text variant="labelSmall" style={{ color: "#DBEAFE" }}>{item.label}</Text>
              </View>
            ))}
          </View>
        </Card.Content>
      </Card>
      <ErrorBanner message={request.error || realtimeError} retry={() => { void request.reload(true); socket?.connect(); }} />
      <SegmentedButtons
        value={filter}
        onValueChange={(value) => {
          if (value === "all" || value === "active" || value === "completed") setFilter(value);
        }}
        buttons={[
          { value: "all", label: `All (${allBookings.length})` },
          { value: "active", label: `Active (${activeCount})` },
          { value: "completed", label: `Done (${completedCount})` },
        ]}
      />
      <View style={styles.between}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Your bookings</Text>
        <Chip compact style={{ backgroundColor: theme.colors.primaryContainer }} textStyle={{ color: theme.colors.onPrimaryContainer }}>
          {visibleBookings.length} shown
        </Chip>
      </View>
      {request.loading ? <LoadingState /> : visibleBookings.length
        ? visibleBookings.map((booking) => <BookingCard key={booking.id} booking={booking} allowCancel onChanged={() => void request.reload(true)} />)
        : allBookings.length
          ? <EmptyState title={`No ${filter} requests`} body="Try another filter to see more of your service activity." />
          : <EmptyState title="No service requests yet" body="Your new booking requests and their updates will appear here." />}
    </Page>
  );
}
