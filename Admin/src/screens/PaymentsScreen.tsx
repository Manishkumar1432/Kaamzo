import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Chip, Text, TextInput } from "react-native-paper";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Booking, PaymentRecord } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

export function PaymentsScreen() {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const payments = useRequest<PaymentRecord[]>(admin ? "/admin/payments" : "/payments");
  const bookings = useRequest<Booking[]>(admin ? "/admin/bookings" : "/bookings");
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paidBookingIds = new Set((payments.data || []).map((payment) => payment.bookingId?._id).filter(Boolean));
  const eligibleBookings = (bookings.data || []).filter((booking) => booking.status !== "Cancelled" && !paidBookingIds.has(booking.id));

  async function createPayment() {
    if (!selectedBooking || !Number(amount)) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/admin/bookings/${selectedBooking.id}/payment`, { amount: Number(amount) });
      setSelectedBooking(null);
      setAmount("");
      await payments.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function updatePayment(payment: PaymentRecord, status: PaymentRecord["status"]) {
    try {
      await api.patch(`/admin/payments/${payment._id}`, { status });
      await payments.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
  }

  return (
    <Page>
      <TopHeader eyebrow={admin ? "Admin workspace" : "Your account"} title="Payments" detail={admin ? "Create service quotes and reconcile records. Payment collection is not connected to a gateway." : "Review payment requests and their latest status."} />
      <ErrorBanner message={error || payments.error} retry={() => void payments.reload(true)} />
      {admin ? (
        <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>Create a payment quote</Text>
          {eligibleBookings.length ? eligibleBookings.map((booking) => <Button key={booking.id} mode={selectedBooking?.id === booking.id ? "contained-tonal" : "outlined"} compact onPress={() => setSelectedBooking(booking)}>
            {booking.bookingId} · {booking.category?.name}
          </Button>) : <Text style={styles.mutedSmall}>No bookings are available for a new quote.</Text>}
          {selectedBooking ? <>
            <TextInput mode="outlined" label="Amount (INR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
            <Button mode="contained" loading={busy} disabled={busy || Number(amount) <= 0} onPress={() => void createPayment()}>Create payment request</Button>
          </> : null}
        </Card.Content></Card>
      ) : null}
      {payments.loading ? <LoadingState /> : payments.data?.length ? payments.data.map((payment) => (
        <Card key={payment._id} style={styles.bookingCard}><Card.Content style={{ gap: 8 }}>
          <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>INR {payment.amount.toFixed(2)}</Text><Chip compact>{payment.status}</Chip></View>
          <Text style={styles.mutedSmall}>Booking {payment.bookingId?.bookingId || "—"} · {payment.bookingId?.status || ""}</Text>
          {admin && payment.customerId ? <Text style={styles.mutedSmall}>Customer: {payment.customerId.name} · {payment.customerId.email}</Text> : null}
          {admin && payment.status === "pending" ? <Button compact mode="outlined" onPress={() => Alert.alert("Reconcile payment", "Only mark this as paid after confirming the payment outside Kaamzo.", [
            { text: "Cancel", style: "cancel" },
            { text: "Confirmed paid", onPress: () => void updatePayment(payment, "paid") },
          ])}>Mark paid (manual confirmation)</Button> : null}
          {admin && payment.status === "paid" ? <Button compact onPress={() => void updatePayment(payment, "refunded")}>Mark refunded</Button> : null}
        </Card.Content></Card>
      )) : !payments.loading ? <EmptyState title="No payment records" body={admin ? "Create a quote after confirming the service price with the customer." : "Payment requests from the service team will appear here."} /> : null}
    </Page>
  );
}
