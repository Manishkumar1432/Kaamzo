import { useState } from "react";
import { Alert, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button, Divider, IconButton, List, Text } from "react-native-paper";
import { LoadingState, Page } from "../components/Screen";
import api, { errorMessage } from "../services/api";
import type { AdminPaymentsStackParamList, ProviderPayoutDetails } from "./screenTypes";
import { ErrorBanner, PaymentStatusChip, styles, useRequest } from "./shared";
import { colors } from "../theme";

type ScreenProps = NativeStackScreenProps<AdminPaymentsStackParamList, "ProviderPayoutDetails">;

export function ProviderPayoutDetailsScreen({ navigation, route }: ScreenProps) {
  const { providerId } = route.params;
  const details = useRequest<ProviderPayoutDetails>(`/admin/providers/${providerId}/payouts`, [providerId]);
  const [busyBookingId, setBusyBookingId] = useState("");
  const [error, setError] = useState("");
  const [expandedSections, setExpandedSections] = useState({ personal: false, work: false, payout: false, history: false });
  const [expandedJobId, setExpandedJobId] = useState("");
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
    <Page>
      <View style={styles.inline}>
        <IconButton icon="arrow-left" accessibilityLabel="Back to payments" onPress={() => navigation.goBack()} />
        <View style={{ flex: 1 }}>
          <Text variant="labelLarge" style={{ color: colors.primary, fontWeight: "700", letterSpacing: 0.8 }}>PROVIDER PAYOUT</Text>
          <Text variant="headlineSmall" style={{ fontWeight: "700" }}>{provider?.name || "Provider details"}</Text>
        </View>
      </View>
      <ErrorBanner message={error || details.error} retry={() => void details.reload(true)} />
      {details.loading ? <LoadingState /> : provider ? <>
        <View style={styles.between}>
          <Text style={styles.body}>Payable: INR {amountDue.toFixed(2)}</Text>
          <Text style={styles.body}>Paid: INR {amountPaid.toFixed(2)}</Text>
        </View>
        <Divider />

        <List.Accordion
          title="Personal details"
          left={(props) => <List.Icon {...props} icon="account-outline" />}
          expanded={expandedSections.personal}
          onPress={() => setExpandedSections((current) => ({ ...current, personal: !current.personal }))}
        >
          <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
          <Text style={styles.body}>{provider.name} · {provider.phone}</Text>
          <Text style={styles.mutedSmall}>{provider.email} · Provider ID: {provider.id}</Text>
          <Text style={styles.mutedSmall}>Account: {provider.isActive ? "Active" : "Inactive"} · Verification: {provider.verificationStatus} · Availability: {provider.availability}</Text>
          <Text style={styles.mutedSmall}>Joined: {new Date(provider.createdAt).toLocaleDateString()}</Text>
          </View>
          <Divider />
        </List.Accordion>
        <Divider />

        <List.Accordion
          title="Work profile"
          left={(props) => <List.Icon {...props} icon="briefcase-outline" />}
          expanded={expandedSections.work}
          onPress={() => setExpandedSections((current) => ({ ...current, work: !current.work }))}
        >
          <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
          <Text style={styles.body}>{provider.address} · PIN {provider.pincode}</Text>
          <Text style={styles.mutedSmall}>Services: {provider.categories.map((category) => category.name).join(", ") || "Not provided"}</Text>
          <Text style={styles.mutedSmall}>Skills: {provider.skills.join(", ") || "Not provided"} · Experience: {provider.experienceYears} years · Completed jobs: {provider.completedJobs}</Text>
          </View>
          <Divider />
        </List.Accordion>
        <Divider />

        <List.Accordion
          title="Bank / UPI payout details"
          left={(props) => <List.Icon {...props} icon="bank-outline" />}
          expanded={expandedSections.payout}
          onPress={() => setExpandedSections((current) => ({ ...current, payout: !current.payout }))}
        >
          <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
          <Text style={styles.body}>Account holder: {provider.accountHolderName || "Not provided"}</Text>
          <Text style={styles.body}>Bank: {provider.bankName || "Not provided"}</Text>
          <Text style={styles.body}>Account number: {provider.bankAccountNumber || "Not provided"}</Text>
          <Text style={styles.body}>IFSC: {provider.ifscCode || "Not provided"}</Text>
          <Text style={styles.body}>Payment mobile number: {provider.paymentMobileNumber || "Not provided"}</Text>
          </View>
          <Divider />
        </List.Accordion>
        <Divider />

        <List.Accordion
          title={`Job and payment history (${jobs.length})`}
          left={(props) => <List.Icon {...props} icon="history" />}
          expanded={expandedSections.history}
          onPress={() => setExpandedSections((current) => ({ ...current, history: !current.history }))}
        >
          {jobs.length ? jobs.map((job) => (
            <View key={job.id}>
              <List.Accordion
                title={`${job.category || "Home service"} · ${job.bookingId}`}
                description={job.completedAt
                  ? `Completed ${new Date(job.completedAt).toLocaleDateString()}`
                  : `Scheduled ${new Date(job.preferredDate).toLocaleDateString()} · ${job.preferredTime}`}
                titleNumberOfLines={2}
                descriptionNumberOfLines={2}
                right={({ isExpanded }) => (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 0 }}>
                    <PaymentStatusChip status={job.status} />
                    <List.Icon icon={isExpanded ? "chevron-up" : "chevron-down"} />
                  </View>
                )}
                expanded={expandedJobId === job.id}
                onPress={() => setExpandedJobId((current) => current === job.id ? "" : job.id)}
              >
                <>
                  <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
                    <Text style={styles.body}>{job.description}</Text>
                    <Text style={styles.mutedSmall}>Customer: {job.customer?.name || "—"} · {job.customer?.phone || "—"} · {job.customer?.email || "—"}</Text>
                    <Text style={styles.mutedSmall}>Scheduled: {new Date(job.preferredDate).toLocaleDateString()} · {job.preferredTime}</Text>
                    <Text style={styles.mutedSmall}>Location: {job.address}{job.landmark ? `, ${job.landmark}` : ""}{job.city ? `, ${job.city}` : ""} · PIN {job.pincode}</Text>
                    <Text style={styles.body}>Provider charge: {job.providerChargedAmount != null ? `INR ${job.providerChargedAmount.toFixed(2)}` : "Not recorded"}</Text>
                    {job.completedAt ? <Text style={styles.mutedSmall}>Completed: {new Date(job.completedAt).toLocaleString()}</Text> : null}
                    {job.payout ? (
                      <PaymentStatusChip status={`Paid INR ${job.payout.amount.toFixed(2)} · ${new Date(job.payout.paidAt).toLocaleDateString()}`} />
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
                  </View>
                  <Divider />
                </>
              </List.Accordion>
            </View>
          )) : <Text style={[styles.mutedSmall, { padding: 16 }]}>No bookings are linked to this provider.</Text>}
        </List.Accordion>
      </> : null}
    </Page>
  );
}
