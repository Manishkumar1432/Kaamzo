import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Chip, Divider, Text, TextInput } from "react-native-paper";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Booking, PaymentRecord, ProviderPayoutDetails, ProviderProfile } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

function AdminProviderPayouts() {
  const providers = useRequest<ProviderProfile[]>("/admin/providers");
  const [selectedProviderId, setSelectedProviderId] = useState("");

  return (
    <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
      <Text variant="titleMedium" style={{ fontWeight: "700" }}>Service provider payouts</Text>
      <Text style={styles.mutedSmall}>Select a provider by their registered mobile number to review their details and completed work.</Text>
      <ErrorBanner message={providers.error} retry={() => void providers.reload(true)} />
      {providers.loading ? <LoadingState /> : providers.data?.length ? providers.data.map((provider) => (
        <Button
          key={provider.userId._id}
          mode={selectedProviderId === provider.userId._id ? "contained-tonal" : "outlined"}
          onPress={() => setSelectedProviderId(provider.userId._id)}
        >
          {provider.userId.phone} · {provider.userId.name}
        </Button>
      )) : !providers.loading ? <Text style={styles.mutedSmall}>No service providers found.</Text> : null}
      {selectedProviderId ? <ProviderPayoutPanel providerId={selectedProviderId} /> : null}
    </Card.Content></Card>
  );
}

function ProviderPayoutPanel({ providerId }: { providerId: string }) {
  const details = useRequest<ProviderPayoutDetails>(`/admin/providers/${providerId}/payouts`, [providerId]);
  const [busyBookingId, setBusyBookingId] = useState("");
  const [error, setError] = useState("");
  const provider = details.data?.provider;
  const hasPayoutMethod = Boolean(provider?.paymentMobileNumber || (provider?.bankAccountNumber && provider?.ifscCode));
  const jobs = details.data?.jobs || [];
  const payableJobs = jobs.filter((job) => (
    job.status === "Completed" && job.providerChargedAmount != null && job.providerChargedAmount > 0 && !job.payout
  ));
  const amountDue = payableJobs.reduce((total, job) => total + (job.providerChargedAmount || 0), 0);
  const amountPaid = jobs.reduce((total, job) => total + (job.payout?.amount || 0), 0);

  async function recordPayout(job: ProviderPayoutDetails["jobs"][number]) {
    setBusyBookingId(job.id);
    setError("");
    try {
      await api.post(`/admin/providers/${providerId}/payouts/${job.id}`);
      await details.reload(true);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusyBookingId("");
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <Divider />
      <ErrorBanner message={error || details.error} retry={() => void details.reload(true)} />
      {details.loading ? <LoadingState /> : provider ? <>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Provider details</Text>
        <View style={styles.between}>
          <Text style={styles.body}>Payable: INR {amountDue.toFixed(2)}</Text>
          <Text style={styles.body}>Paid: INR {amountPaid.toFixed(2)}</Text>
        </View>

        <Text variant="titleSmall">Personal details</Text>
        <Text style={styles.body}>{provider.name} · {provider.phone}</Text>
        <Text style={styles.mutedSmall}>{provider.email} · Provider ID: {provider.id}</Text>
        <Text style={styles.mutedSmall}>Account: {provider.isActive ? "Active" : "Inactive"} · Verification: {provider.verificationStatus} · Availability: {provider.availability}</Text>
        <Text style={styles.mutedSmall}>Joined: {new Date(provider.createdAt).toLocaleDateString()}</Text>

        <Text variant="titleSmall">Work profile</Text>
        <Text style={styles.body}>{provider.address} · PIN {provider.pincode}</Text>
        <Text style={styles.mutedSmall}>Services: {provider.categories.map((category) => category.name).join(", ") || "Not provided"}</Text>
        <Text style={styles.mutedSmall}>Skills: {provider.skills.join(", ") || "Not provided"} · Experience: {provider.experienceYears} years · Completed jobs: {provider.completedJobs}</Text>

        <Text variant="titleSmall">Bank / UPI payout details</Text>
        <Text style={styles.body}>Account holder: {provider.accountHolderName || "Not provided"}</Text>
        <Text style={styles.body}>Bank: {provider.bankName || "Not provided"}</Text>
        <Text style={styles.body}>Account number: {provider.bankAccountNumber || "Not provided"}</Text>
        <Text style={styles.body}>IFSC: {provider.ifscCode || "Not provided"}</Text>
        <Text style={styles.body}>Payment mobile number: {provider.paymentMobileNumber || "Not provided"}</Text>

        <Divider />
        <Text variant="titleSmall">Job and payment history</Text>
        {jobs.length ? jobs.map((job) => (
          <Card key={job.id} mode="outlined"><Card.Content style={{ gap: 6 }}>
            <View style={styles.between}>
              <Text variant="titleSmall" style={{ flex: 1, fontWeight: "700" }}>{job.bookingId} · {job.category || "Home service"}</Text>
              <Chip compact>{job.status}</Chip>
            </View>
            <Text style={styles.body}>{job.description}</Text>
            <Text style={styles.mutedSmall}>Customer: {job.customer?.name || "—"} · {job.customer?.phone || "—"} · {job.customer?.email || "—"}</Text>
            <Text style={styles.mutedSmall}>Scheduled: {new Date(job.preferredDate).toLocaleDateString()} · {job.preferredTime}</Text>
            <Text style={styles.mutedSmall}>Location: {job.address}{job.landmark ? `, ${job.landmark}` : ""}{job.city ? `, ${job.city}` : ""} · PIN {job.pincode}</Text>
            <Text style={styles.body}>Provider charge: {job.providerChargedAmount != null ? `INR ${job.providerChargedAmount.toFixed(2)}` : "Not recorded"}</Text>
            {job.completedAt ? <Text style={styles.mutedSmall}>Completed: {new Date(job.completedAt).toLocaleString()}</Text> : null}
            {job.payout ? (
              <Chip compact style={{ alignSelf: "flex-start" }}>Paid INR {job.payout.amount.toFixed(2)} · {new Date(job.payout.paidAt).toLocaleDateString()}</Chip>
            ) : job.status === "Completed" && (job.providerChargedAmount == null || job.providerChargedAmount <= 0) ? (
              <Text style={styles.mutedSmall}>Cannot pay until the provider charge amount is recorded.</Text>
            ) : job.status === "Completed" && !hasPayoutMethod ? (
              <Text style={styles.mutedSmall}>Add a bank account with IFSC or a payment mobile number before paying.</Text>
            ) : job.status === "Completed" && job.providerChargedAmount != null && job.providerChargedAmount > 0 ? (
              <Button
                compact
                mode="contained"
                loading={busyBookingId === job.id}
                disabled={Boolean(busyBookingId)}
                onPress={() => Alert.alert(
                  "Record provider payment",
                  `After sending INR ${job.providerChargedAmount?.toFixed(2)} to this provider by bank/UPI, confirm to record the payout for ${job.bookingId}.`,
                  [
                    { text: "Cancel", style: "cancel" },
                    { text: "Transfer sent", onPress: () => void recordPayout(job) },
                  ],
                )}
              >
                Record manual payment sent
              </Button>
            ) : null}
          </Card.Content></Card>
        )) : <Text style={styles.mutedSmall}>No bookings are linked to this provider.</Text>}
      </> : null}
    </View>
  );
}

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
      <TopHeader eyebrow={admin ? "Admin workspace" : "Your account"} title="Payments" detail={admin ? "Review provider work, record manual payouts, and manage customer payment records." : "Review payment requests and their latest status."} />
      <ErrorBanner message={error || payments.error} retry={() => void payments.reload(true)} />
      {admin ? (
        <AdminProviderPayouts />
      ) : null}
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
