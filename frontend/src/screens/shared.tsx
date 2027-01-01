import React, { useCallback, useEffect, useState } from "react";
import { Alert, Image, Linking, StyleSheet, View } from "react-native";
import { Button, Card, Chip, Text, TextInput, useTheme } from "react-native-paper";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import api, { errorMessage } from "../services/api";
import { styles as shared } from "../components/Screen";
import { colors } from "../theme";
import type { Booking } from "./screenTypes";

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
  return (
    <View style={styles.header}>
      <Text variant="labelLarge" style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>
      <Text variant="headlineSmall" style={shared.heading}>{title}</Text>
      {detail ? <Text style={shared.muted}>{detail}</Text> : null}
    </View>
  );
}

export function ErrorBanner({ message, retry }: { message: string; retry?: () => void }) {
  const theme = useTheme();
  if (!message) return null;
  return <Card style={[styles.errorCard, { backgroundColor: theme.dark ? "#3B1D25" : "#FFF0F0", borderColor: theme.dark ? "#7F2938" : "#FAD1D1" }]}><Card.Content style={styles.inline}><Text style={{ color: theme.colors.error, flex: 1 }}>{message}</Text>{retry ? <Button compact onPress={retry}>Retry</Button> : null}</Card.Content></Card>;
}

export function BookingCard({ booking, allowCancel, onChanged }: { booking: Booking; allowCancel?: boolean; onChanged?: () => void }) {
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const [error, setError] = useState("");
  const [satisfied, setSatisfied] = useState<boolean | null>(null);
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [savingFeedback, setSavingFeedback] = useState(false);

  async function cancelBooking() {
    try {
      await api.post(`/bookings/${booking.id}/cancel`);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
  }

  async function openPhonePe() {
    try {
      const upiId = encodeURIComponent("9304248307@ybl");
      await Linking.openURL(`phonepe://pay?pa=${upiId}&cu=INR`);
    } catch {
      Alert.alert("PhonePe unavailable", "Could not open the PhonePe payment screen. Make sure PhonePe is installed and try again.");
    }
  }

  async function submitFeedback() {
    const amountPaidValue = Number(amountPaid);
    if (satisfied === null || rating < 1 || !Number.isFinite(amountPaidValue) || amountPaidValue <= 0 || amountPaidValue > 10_000_000) return;
    setSavingFeedback(true);
    setError("");
    try {
      await api.post(`/bookings/${booking.id}/feedback`, { satisfied, rating, review: review.trim(), amountPaid: amountPaidValue });
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSavingFeedback(false); }
  }

  return (
    <Card style={styles.bookingCard}>
      <Card.Content style={{ gap: 9 }}>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Text variant="labelMedium" style={styles.eyebrow}>{booking.bookingId}</Text>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>{booking.category?.name || "Home service"}</Text>
          </View>
          <Chip compact style={[styles.statusChip, { backgroundColor: theme.colors.primaryContainer }]} textStyle={{ color: theme.colors.onPrimaryContainer }}>{booking.status}</Chip>
        </View>
        <Text numberOfLines={2} style={styles.body}>{booking.description}</Text>
        <Text style={styles.mutedSmall}>⌖ {booking.landmark || booking.city} · {booking.pincode}</Text>
        <Text style={styles.mutedSmall}>◷ {new Date(booking.preferredDate).toLocaleDateString()} · {booking.preferredTime}</Text>
        {booking.imageUrl ? <Image source={{ uri: booking.imageUrl }} style={styles.bookingImage} /> : null}
        {booking.provider ? <Text style={styles.body}>Provider: {booking.provider.name}{booking.provider.phone ? ` · ${booking.provider.phone}` : " · contact via admin"}</Text> : null}
        {booking.providerChargedAmount != null ? <Text style={styles.body}>Provider charge: INR {booking.providerChargedAmount.toFixed(2)}</Text> : null}
        {allowCancel && booking.status === "Completed" ? (
          booking.feedbackSubmittedAt ? (
            <View style={{ gap: 4 }}>
              <Text variant="titleSmall">Your feedback</Text>
              <Text style={styles.body}>{booking.customerSatisfied ? "Satisfied" : "Not satisfied"} · {"★".repeat(booking.customerRating || 0)}{"☆".repeat(5 - (booking.customerRating || 0))}</Text>
              {booking.customerReview ? <Text style={styles.body}>{booking.customerReview}</Text> : null}
              {booking.reportedPaidAmount != null ? (
                <Text style={styles.mutedSmall}>
                  Amount reported paid: INR {booking.reportedPaidAmount.toFixed(2)} · {booking.reportedPaymentVerifiedAt ? "Verified" : "Awaiting admin verification"}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <Text variant="titleSmall">Was the service satisfactory?</Text>
              <View style={styles.inline}>
                <Button compact mode={satisfied === true ? "contained" : "outlined"} onPress={() => setSatisfied(true)}>Satisfied</Button>
                <Button compact mode={satisfied === false ? "contained" : "outlined"} onPress={() => setSatisfied(false)}>Not satisfied</Button>
              </View>
              <Text variant="titleSmall">Rate the service</Text>
              <View style={styles.inline}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <Button key={value} compact onPress={() => setRating(value)} accessibilityLabel={`${value} star${value === 1 ? "" : "s"}`}>
                    {value <= rating ? "★" : "☆"}
                  </Button>
                ))}
              </View>
              <TextInput
                mode="outlined"
                label="Write a review (optional)"
                value={review}
                onChangeText={setReview}
                multiline
                numberOfLines={3}
                maxLength={1000}
              />
              <TextInput
                mode="outlined"
                label="Amount you paid (INR)"
                placeholder="Enter the amount paid"
                value={amountPaid}
                onChangeText={setAmountPaid}
                keyboardType="decimal-pad"
              />
              {satisfied === true ? (
                <View style={{ gap: 8 }}>
                  <Text variant="titleSmall">Choose a payment method</Text>
                  <Card
                    style={[styles.paymentMethodCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline }]}
                    onPress={() => navigation.navigate("PaymentQr")}
                  >
                    <Card.Content style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <View style={[styles.paymentMethodIcon, { backgroundColor: theme.colors.secondaryContainer }]}>
                        <Ionicons name="qr-code-outline" size={23} color={theme.colors.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="titleSmall" style={{ fontWeight: "700" }}>Pay by QR code</Text>
                        <Text style={styles.mutedSmall}>Open the PhonePe QR code</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={theme.colors.onSurfaceVariant} />
                    </Card.Content>
                  </Card>
                  <Card
                    style={[styles.paymentMethodCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline }]}
                    onPress={() => void openPhonePe()}
                  >
                    <Card.Content style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                      <View style={[styles.paymentMethodIcon, { backgroundColor: theme.colors.primaryContainer }]}>
                        <Ionicons name="phone-portrait-outline" size={22} color={theme.colors.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text variant="titleSmall" style={{ fontWeight: "700" }}>Pay by PhonePe number</Text>
                        <Text variant="titleMedium" style={{ color: theme.colors.primary, fontWeight: "700" }}>9304248307</Text>
                        <Text style={styles.mutedSmall}>Opens PhonePe with the payee ready</Text>
                      </View>
                    </Card.Content>
                  </Card>
                </View>
              ) : null}
              <Button
                mode="contained"
                disabled={satisfied === null || rating < 1 || !Number.isFinite(Number(amountPaid)) || Number(amountPaid) <= 0 || Number(amountPaid) > 10_000_000 || savingFeedback}
                loading={savingFeedback}
                onPress={() => void submitFeedback()}
              >
                Submit feedback
              </Button>
            </View>
          )
        ) : null}
        {booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name}{booking.customer.phone ? ` · ${booking.customer.phone}` : " · contact via admin"}</Text> : null}
        {allowCancel && !["In Progress", "Completed", "Cancelled"].includes(booking.status) ? <Button compact textColor={theme.colors.error} onPress={() => Alert.alert("Cancel request", "Are you sure you want to cancel this service request?", [
          { text: "Keep request", style: "cancel" },
          { text: "Cancel request", style: "destructive", onPress: () => void cancelBooking() },
        ])}>Cancel request</Button> : null}
        {error ? <Text style={{ color: theme.colors.error }}>{error}</Text> : null}
      </Card.Content>
    </Card>
  );
}

export const styles = StyleSheet.create({
  header: { gap: 4, paddingTop: 4, paddingBottom: 8 },
  eyebrow: { color: colors.primary, fontWeight: "700", letterSpacing: 0.8 },
  heroShadow: { borderRadius: 18, backgroundColor: "#0B1F47", elevation: 5, shadowColor: colors.primary, shadowOpacity: 0.2, shadowOffset: { width: 0, height: 7 }, shadowRadius: 14 },
  heroBanner: { width: "100%", aspectRatio: 2, borderRadius: 18, overflow: "hidden" },
  heroBannerImage: { borderRadius: 18 },
  heroBookTarget: { position: "absolute", left: "3.5%", top: "56%", width: "31%", height: "24%", borderRadius: 28, backgroundColor: "transparent" },
  profileHero: { borderRadius: 18, backgroundColor: colors.primary, overflow: "hidden" },
  profileHeroContent: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8 },
  profileAvatar: { backgroundColor: "#FFFFFF" },
  profileAvatarLabel: { color: colors.primary, fontWeight: "800" },
  profileHeroName: { color: "#FFFFFF", fontWeight: "800" },
  profileHeroEmail: { color: "#DCE5FF", fontSize: 13 },
  profileRoleChip: { alignSelf: "flex-start", backgroundColor: "#FFFFFF" },
  profileRoleText: { color: colors.primary, fontWeight: "700" },
  profileStatusCard: { borderRadius: 14 },
  verifiedChip: { backgroundColor: "#E8F7EE" },
  pendingChip: { backgroundColor: "#FFF4DB" },
  profileProgress: { height: 8, borderRadius: 8, backgroundColor: "#E8ECF5" },
  profileQuickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  profileQuickCard: { width: "48%", borderRadius: 14, elevation: 1 },
  profileQuickContent: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 8 },
  profileSignOutCard: { borderRadius: 14 },
  appearanceContent: { flexDirection: "row", alignItems: "center", gap: 12 },
  appearanceIcon: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.orangeTint },
  providerHero: { borderRadius: 18, backgroundColor: colors.primary, elevation: 3, shadowColor: colors.primary, shadowOpacity: 0.16, shadowOffset: { width: 0, height: 6 }, shadowRadius: 12 },
  providerHeroTitle: { color: "#FFFFFF", fontWeight: "800" },
  providerHeroText: { color: "#DCEBFF", lineHeight: 20, marginTop: 4 },
  providerIconBadge: { width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  providerAvailableChip: { backgroundColor: "#E8F7EE" },
  providerUnavailableChip: { backgroundColor: "#FFF4DB" },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryCard: { width: "31.5%", borderRadius: 14, minHeight: 112, elevation: 1 },
  categoryIconBadge: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.orangeTint, alignItems: "center", justifyContent: "center", marginBottom: 3 },
  categoryIcon: { fontSize: 22 },
  bookingCard: { borderRadius: 16, elevation: 1 },
  formCard: { borderRadius: 18, elevation: 1 },
  statusChip: { backgroundColor: colors.blueTint },
  body: { lineHeight: 20 },
  mutedSmall: { fontSize: 12 },
  linkText: { color: colors.primary, fontWeight: "700" },
  inline: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  errorCard: { borderRadius: 12, backgroundColor: "#FFF0F0", borderWidth: 1, borderColor: "#FAD1D1" },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { width: "48%", borderRadius: 14, elevation: 1 },
  metricValue: { color: colors.primary, fontWeight: "800" },
  bookingImage: { width: "100%", height: 160, borderRadius: 14 },
  paymentMethodCard: { borderRadius: 14, borderWidth: 1, elevation: 0 },
  paymentMethodIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  messageBubble: { alignSelf: "flex-start", maxWidth: "90%", borderRadius: 14, padding: 12, gap: 5 },
  unreadCard: { borderWidth: 1, borderColor: colors.blueBorder },
});
