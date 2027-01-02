import React, { useCallback, useEffect, useState } from "react";
import { Alert, Image, StyleSheet, View } from "react-native";
import { DrawerActions, useNavigation } from "@react-navigation/native";
import { Button, Card, Chip, Divider, IconButton, Switch, Text, useTheme } from "react-native-paper";
import api, { errorMessage } from "../services/api";
import { styles as shared } from "../components/Screen";
import { colors } from "../theme";
import type { Booking, ProviderProfile } from "./screenTypes";

export function useRequest<T>(url: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async (refresh = false) => {
    try {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      const response = await api.get(url);
      setData(response.data as T);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => { void load(); }, [load]);
  return { data, loading, error, refreshing, reload: load };
}

export function TopHeader({ eyebrow, title, detail }: { eyebrow: string; title: string; detail?: string }) {
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="labelLarge" style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>
          <Text variant="headlineSmall" style={shared.heading}>{title}</Text>
        </View>
        <IconButton
          icon="menu"
          accessibilityLabel="Open navigation menu"
          onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
        />
      </View>
      {detail ? <Text style={shared.muted}>{detail}</Text> : null}
    </View>
  );
}

export function ErrorBanner({ message, retry }: { message: string; retry?: () => void }) {
  const theme = useTheme();
  if (!message) return null;
  return <Card style={[styles.errorCard, { backgroundColor: theme.dark ? "#3B1D25" : "#FFF0F0", borderColor: theme.dark ? "#7F2938" : "#FAD1D1" }]}><Card.Content style={styles.inline}><Text style={{ color: theme.colors.error, flex: 1 }}>{message}</Text>{retry ? <Button compact onPress={retry}>Retry</Button> : null}</Card.Content></Card>;
}

export function PaymentStatusChip({ status }: { status: string }) {
  const palette = status === "Completed"
    ? { backgroundColor: "#E8F7EE", color: "#155E36" }
    : status === "Cancelled"
      ? { backgroundColor: "#FEE4E2", color: "#B42332" }
      : { backgroundColor: "#FFF4DB", color: "#6B4E00" };
  return <Chip compact style={{ backgroundColor: palette.backgroundColor }} textStyle={{ color: palette.color }}>{status}</Chip>;
}

export function BookingCard({ booking, admin, allowCancel, onChanged }: { booking: Booking; admin?: boolean; allowCancel?: boolean; onChanged?: () => void }) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [providerId, setProviderId] = useState("");
  const [status, setStatus] = useState(booking.status);
  const [sharing, setSharing] = useState(Boolean(booking.contactSharingAuthorized));
  const [reportedPaymentVerifiedAt, setReportedPaymentVerifiedAt] = useState(booking.reportedPaymentVerifiedAt || null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const pendingStatus = ["Pending", "Under Review"].includes(status);
  const matchingProviders = providers.filter((provider) =>
    provider.pincode.trim() === booking.pincode.trim()
    && provider.categoryIds.some((category) => category.name === booking.category?.name),
  );

  async function cancelBooking() {
    try {
      await api.post(`/bookings/${booking.id}/cancel`);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
  }

  async function loadProviders() {
    try {
      const response = await api.get(`/admin/providers?verificationStatus=verified&pincode=${encodeURIComponent(booking.pincode.trim())}`);
      setProviders(response.data as ProviderProfile[]);
    } catch (requestError) { setError(errorMessage(requestError)); }
  }
  async function assign() {
    if (!matchingProviders.some((provider) => provider.userId._id === providerId)) return;
    setSaving(true);
    setError("");
    try {
      await api.post(`/admin/bookings/${booking.id}/assign`, { providerId });
      setExpanded(false);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSaving(false); }
  }
  async function updateStatus(nextStatus: string) {
    setSaving(true);
    try {
      await api.patch(`/admin/bookings/${booking.id}/status`, { status: nextStatus });
      setStatus(nextStatus);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSaving(false); }
  }
  async function updateSharing(value: boolean) {
    setSharing(value);
    try {
      await api.patch(`/admin/bookings/${booking.id}/contact-sharing`, { authorized: value });
      onChanged?.();
    } catch (requestError) { setSharing(!value); setError(errorMessage(requestError)); }
  }
  async function confirmReportedPayment() {
    setSaving(true);
    setError("");
    try {
      const response = await api.post(`/admin/bookings/${booking.id}/confirm-reported-payment`);
      setReportedPaymentVerifiedAt(response.data.booking.reportedPaymentVerifiedAt);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSaving(false); }
  }

  return (
    <Card style={styles.bookingCard}>
      <Card.Content style={{ gap: 9 }}>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Text variant="labelMedium" style={styles.eyebrow}>{booking.bookingId}</Text>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>{booking.category?.name || "Home service"}</Text>
          </View>
          <Chip
            compact
            style={[styles.statusChip, { backgroundColor: pendingStatus ? (theme.dark ? "#4A3715" : "#FFF4DB") : theme.colors.primaryContainer }]}
            textStyle={{ color: pendingStatus ? (theme.dark ? "#FDE68A" : "#6B4E00") : theme.colors.onPrimaryContainer }}
          >
            {status}
          </Chip>
        </View>
        <Text numberOfLines={expanded ? 5 : 2} style={styles.body}>{booking.description}</Text>
        <Text style={styles.mutedSmall}>⌖ {booking.landmark || booking.city} · {booking.pincode}</Text>
        <Text style={styles.mutedSmall}>◷ {new Date(booking.preferredDate).toLocaleDateString()} · {booking.preferredTime}</Text>
        {booking.imageUrl ? <Image source={{ uri: booking.imageUrl }} style={styles.bookingImage} /> : null}
        {!admin && booking.provider ? <Text style={styles.body}>Provider: {booking.provider.name}{booking.provider.phone ? ` · ${booking.provider.phone}` : " · contact via admin"}</Text> : null}
        {!admin && booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name}{booking.customer.phone ? ` · ${booking.customer.phone}` : " · contact via admin"}</Text> : null}
        {allowCancel && !["Completed", "Cancelled"].includes(status) ? <Button compact textColor={theme.colors.error} onPress={() => Alert.alert("Cancel request", "Are you sure you want to cancel this service request?", [
          { text: "Keep request", style: "cancel" },
          { text: "Cancel request", style: "destructive", onPress: () => void cancelBooking() },
        ])}>Cancel request</Button> : null}
        {admin && booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name} · {booking.customer.phone} · {booking.customer.email}</Text> : null}
        {admin && booking.provider ? <Text style={styles.body}>Provider: {booking.provider.name} · {booking.provider.phone}</Text> : null}
        {admin && booking.providerChargedAmount != null ? <Text style={styles.body}>Provider charged: INR {booking.providerChargedAmount.toFixed(2)}</Text> : null}
        {admin && booking.status === "Completed" ? (
          <View style={{ gap: 4 }}>
            <Text variant="titleSmall">Customer feedback</Text>
            {booking.feedbackSubmittedAt
              ? (
                <>
                  <Text style={styles.body}>{booking.customerSatisfied ? "Satisfied" : "Not satisfied"} · {"★".repeat(booking.customerRating || 0)}{"☆".repeat(5 - (booking.customerRating || 0))}</Text>
                  {booking.reportedPaidAmount != null ? (
                    <View style={{ gap: 4 }}>
                      <Text style={styles.body}>Customer reported paid: INR {booking.reportedPaidAmount.toFixed(2)}</Text>
                      {reportedPaymentVerifiedAt
                        ? <Chip compact style={{ alignSelf: "flex-start" }}>Payment verified</Chip>
                        : <Button
                          compact
                          mode="contained"
                          disabled={saving}
                          loading={saving}
                          onPress={() => Alert.alert(
                            "Verify reported payment",
                            `Customer reports INR ${booking.reportedPaidAmount?.toFixed(2)} paid. Confirm only after verifying that the payment was received.`,
                            [
                              { text: "Cancel", style: "cancel" },
                              { text: "Confirm received", onPress: () => void confirmReportedPayment() },
                            ],
                          )}
                        >
                          Confirm payment received
                        </Button>}
                    </View>
                  ) : null}
                </>
              )
              : <Text style={styles.mutedSmall}>Not submitted yet</Text>}
          </View>
        ) : null}
        {admin ? (
          <>
            <Divider />
            <View style={styles.between}><Text>Allow customer/provider contact sharing</Text><Switch value={sharing} onValueChange={updateSharing} /></View>
            <View style={styles.inline}>
              <Button compact mode="outlined" onPress={() => { setExpanded(!expanded); if (!providers.length) void loadProviders(); }}>Assign provider</Button>
              <Button compact onPress={() => {
                const next = ["Under Review", "Provider Assigned", "Accepted", "In Progress", "Completed", "Cancelled"];
                Alert.alert("Update booking status", "Choose the next status.", [
                  ...next.map((value) => ({ text: value, onPress: () => { void updateStatus(value); } })),
                  { text: "Cancel", style: "cancel" },
                ]);
              }}>Change status</Button>
            </View>
            {expanded ? (
              <View style={{ gap: 8 }}>
                <Text variant="labelLarge">Verified providers for this PIN code and service</Text>
                {matchingProviders.map((provider) => (
                  <Chip key={provider.userId._id} selected={providerId === provider.userId._id} onPress={() => setProviderId(provider.userId._id)}>
                    {provider.userId.name} · {provider.availability}
                  </Chip>
                ))}
                {!matchingProviders.length ? <Text style={shared.muted}>No verified provider matches this PIN code and service.</Text> : null}
                <Button mode="contained" disabled={!matchingProviders.some((provider) => provider.userId._id === providerId) || saving} loading={saving} onPress={assign}>Confirm assignment</Button>
              </View>
            ) : null}
          </>
        ) : null}
        {error ? <Text style={{ color: theme.colors.error }}>{error}</Text> : null}
      </Card.Content>
    </Card>
  );
}

export const styles = StyleSheet.create({
  header: { gap: 4, paddingTop: 4, paddingBottom: 8 },
  headerRow: { flexDirection: "row", alignItems: "center", marginRight: -8 },
  eyebrow: { color: colors.primary, fontWeight: "700", letterSpacing: 0.8 },
  heroShadow: { borderRadius: 22, backgroundColor: "#0B1F47", elevation: 5, shadowColor: colors.primary, shadowOpacity: 0.2, shadowOffset: { width: 0, height: 7 }, shadowRadius: 14 },
  heroBanner: { width: "100%", aspectRatio: 2, borderRadius: 22, overflow: "hidden" },
  heroBannerImage: { borderRadius: 22 },
  heroBookTarget: { position: "absolute", left: "3.5%", top: "56%", width: "31%", height: "24%", borderRadius: 28, backgroundColor: "transparent" },
  profileHero: { borderRadius: 22, backgroundColor: colors.primary, overflow: "hidden" },
  profileHeroContent: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8 },
  profileAvatar: { backgroundColor: "#FFFFFF" },
  profileAvatarLabel: { color: colors.primary, fontWeight: "800" },
  profileHeroName: { color: "#FFFFFF", fontWeight: "800" },
  profileHeroEmail: { color: "#DCE5FF", fontSize: 13 },
  profileRoleChip: { alignSelf: "flex-start", backgroundColor: "#FFFFFF" },
  profileRoleText: { color: colors.primary, fontWeight: "700" },
  profileStatusCard: { borderRadius: 18 },
  verifiedChip: { backgroundColor: "#E8F7EE" },
  pendingChip: { backgroundColor: "#FFF4DB" },
  profileProgress: { height: 8, borderRadius: 8, backgroundColor: "#E8ECF5" },
  profileQuickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  profileQuickCard: { width: "48%", borderRadius: 18, elevation: 1 },
  profileQuickContent: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 8 },
  profileSignOutCard: { borderRadius: 18 },
  appearanceContent: { flexDirection: "row", alignItems: "center", gap: 12 },
  appearanceIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.orangeTint },
  providerHero: { borderRadius: 22, backgroundColor: colors.primary, elevation: 3, shadowColor: colors.primary, shadowOpacity: 0.16, shadowOffset: { width: 0, height: 6 }, shadowRadius: 12 },
  providerHeroTitle: { color: "#FFFFFF", fontWeight: "800" },
  providerHeroText: { color: "#DCEBFF", lineHeight: 20, marginTop: 4 },
  providerIconBadge: { width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  providerAvailableChip: { backgroundColor: "#E8F7EE" },
  providerUnavailableChip: { backgroundColor: "#FFF4DB" },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryCard: { width: "31.5%", borderRadius: 18, minHeight: 112, elevation: 1 },
  categoryIconBadge: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.orangeTint, alignItems: "center", justifyContent: "center", marginBottom: 3 },
  categoryIcon: { fontSize: 22 },
  bookingCard: { borderRadius: 20, elevation: 1 },
  formCard: { borderRadius: 22, elevation: 1 },
  statusChip: { backgroundColor: colors.blueTint },
  body: { lineHeight: 20 },
  mutedSmall: { fontSize: 12 },
  linkText: { color: colors.primary, fontWeight: "700" },
  inline: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  errorCard: { borderRadius: 16, backgroundColor: "#FFF0F0", borderWidth: 1, borderColor: "#FAD1D1" },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { width: "31%", borderRadius: 18, elevation: 1 },
  metricValue: { color: colors.primary, fontWeight: "800" },
  bookingImage: { width: "100%", height: 160, borderRadius: 14 },
  messageBubble: { alignSelf: "flex-start", maxWidth: "90%", borderRadius: 14, padding: 12, gap: 5 },
  unreadCard: { borderWidth: 1, borderColor: colors.blueBorder },
});
