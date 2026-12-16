import { View } from "react-native";
import { Card, Text } from "react-native-paper";
import { LoadingState, Page } from "../components/Screen";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

export function AdminOverviewScreen() {
  const overview = useRequest<Record<string, number>>("/admin/overview");
  const items = [
    ["Customers", overview.data?.customers], ["Providers", overview.data?.providers], ["All bookings", overview.data?.totalBookings],
    ["Pending requests", overview.data?.pendingRequests], ["Active jobs", overview.data?.assignedJobs], ["Completed", overview.data?.completedJobs],
    ["Cancelled", overview.data?.cancelledJobs], ["Revenue (INR)", overview.data?.revenue],
  ];
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Operations overview" detail="A live snapshot of service requests and fulfillment." />
      <ErrorBanner message={overview.error} retry={() => void overview.reload(true)} />
      {overview.loading ? <LoadingState /> : <View style={styles.metrics}>{items.map(([label, count]) => (
        <Card key={label} style={styles.metric}><Card.Content><Text variant="headlineSmall" style={styles.metricValue}>{count ?? 0}</Text><Text style={styles.mutedSmall}>{label}</Text></Card.Content></Card>
      ))}</View>}
      <Text style={styles.mutedSmall}>Revenue reflects payment records marked paid. Connect a payment gateway before accepting live payments.</Text>
    </Page>
  );
}
