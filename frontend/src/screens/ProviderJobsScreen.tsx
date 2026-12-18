import { useCallback, useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, Text } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

export function ProviderJobsScreen() {
  const result = useRequest<{ verificationStatus: string; availability: string; jobs: Booking[] }>("/bookings/provider/jobs");
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => { void result.reload(true); }, [result.reload]));

  async function update(booking: Booking, status: string) {
    try {
      await api.patch(`/bookings/provider/jobs/${booking.id}/status`, { status });
      await result.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
  }
  if (result.loading) return <LoadingState />;
  const data = result.data;
  return (
    <Page>
      <TopHeader eyebrow="Provider workspace" title="Your jobs" detail={data?.verificationStatus === "verified" ? "Admin-assigned jobs, coordinated through Kaamzo." : "Your provider profile is awaiting admin verification."} />
      <Button compact icon="refresh" loading={result.refreshing} onPress={() => void result.reload(true)}>Refresh jobs</Button>
      <ErrorBanner message={error || result.error} retry={() => void result.reload(true)} />
      {data?.verificationStatus !== "verified" ? <EmptyState title="Verification in progress" body="You will receive job assignments after the admin team verifies your profile." /> : null}
      {data?.jobs?.length ? data.jobs.map((booking) => (
        <Card key={booking.id} style={styles.bookingCard}><Card.Content style={{ gap: 9 }}>
          <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>{booking.category?.name}</Text><Chip compact>{booking.status}</Chip></View>
          <Text style={styles.eyebrow}>{booking.bookingId}</Text><Text>{booking.description}</Text>
          <Text style={styles.mutedSmall}>{booking.address}, {booking.city} · {booking.pincode}</Text>
          {booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name}{booking.customer.phone ? ` · ${booking.customer.phone}` : " · contact admin"}</Text> : <Text style={styles.mutedSmall}>Coordinate with the admin for customer communication.</Text>}
          <Text style={styles.mutedSmall}>{new Date(booking.preferredDate).toLocaleDateString()} · {booking.preferredTime}</Text>
          {booking.status === "Provider Assigned" ? <Button mode="contained" onPress={() => void update(booking, "Accepted")}>Accept job</Button> : null}
          {booking.status === "Accepted" ? <Button mode="contained" onPress={() => void update(booking, "In Progress")}>Start job</Button> : null}
          {booking.status === "In Progress" ? <Button mode="contained" onPress={() => void update(booking, "Completed")}>Mark completed</Button> : null}
        </Card.Content></Card>
      )) : data?.verificationStatus === "verified" ? <EmptyState title="No assigned jobs yet" body="New jobs will appear after the admin team assigns them to you." /> : null}
    </Page>
  );
}
