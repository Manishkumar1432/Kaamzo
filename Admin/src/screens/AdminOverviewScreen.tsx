import { View } from "react-native";
import { Button, Card, ProgressBar, Text, useTheme } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import { LoadingState, Page } from "../components/Screen";
import { useAppRefresh } from "../context/AppRefreshContext";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

type OverviewStats = {
  customers: number;
  providers: number;
  totalBookings: number;
  pendingRequests: number;
  assignedJobs: number;
  completedJobs: number;
  cancelledJobs: number;
  revenue: number;
};

type StatusSegment = { label: string; value: number; color: string };

export function AdminOverviewScreen() {
  const { refreshAll } = useAppRefresh();
  const theme = useTheme();
  const overview = useRequest<OverviewStats>("/admin/overview");
  const items = [
    ["Customers", overview.data?.customers], ["Providers", overview.data?.providers], ["All bookings", overview.data?.totalBookings],
    ["Pending requests", overview.data?.pendingRequests], ["Active jobs", overview.data?.assignedJobs], ["Completed", overview.data?.completedJobs],
    ["Cancelled", overview.data?.cancelledJobs], ["Revenue (INR)", overview.data?.revenue],
  ];
  const segments: StatusSegment[] = [
    { label: "Pending", value: overview.data?.pendingRequests ?? 0, color: "#E6A817" },
    { label: "Active", value: overview.data?.assignedJobs ?? 0, color: "#3567D6" },
    { label: "Completed", value: overview.data?.completedJobs ?? 0, color: "#2D9A69" },
    { label: "Cancelled", value: overview.data?.cancelledJobs ?? 0, color: "#D84A4A" },
  ];
  const maxStatusCount = Math.max(1, ...segments.map((segment) => segment.value));
  const totalBookings = overview.data?.totalBookings ?? 0;
  const completionRate = totalBookings ? Math.round((segments[2].value / totalBookings) * 100) : 0;

  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Operations overview" detail="A live snapshot of service requests and fulfillment." />
      <View style={styles.between}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Overview data</Text>
        <Button mode="outlined" icon="refresh" compact onPress={refreshAll}>Refresh All</Button>
      </View>
      <ErrorBanner message={overview.error} retry={() => void overview.reload(true)} />
      {overview.loading ? <LoadingState /> : overview.data ? (
        <>
          <View style={styles.metrics}>{items.map(([label, count]) => (
            <Card key={label} style={styles.metric}><Card.Content><Text variant="headlineSmall" style={styles.metricValue}>{count ?? 0}</Text><Text style={styles.mutedSmall}>{label}</Text></Card.Content></Card>
          ))}</View>
          <Card style={styles.bookingCard}>
            <Card.Content style={{ gap: 14 }}>
              <View style={styles.between}>
                <View style={{ flex: 1 }}>
                  <Text variant="titleLarge" style={{ fontWeight: "700" }}>Booking analytics</Text>
                  <Text style={styles.mutedSmall}>Current service request status overview</Text>
                </View>
                <Button compact icon="refresh" loading={overview.refreshing} onPress={() => void overview.reload(true)}>Refresh</Button>
              </View>

              <View style={overviewStyles.chartPanel}>
                <View style={overviewStyles.donutWrap}>
                  <StatusDonut segments={segments} total={totalBookings} trackColor={theme.colors.surfaceVariant} />
                  <View pointerEvents="none" style={overviewStyles.donutCenter}>
                    <Text variant="headlineSmall" style={{ fontWeight: "800" }}>{totalBookings}</Text>
                    <Text style={styles.mutedSmall}>Bookings</Text>
                  </View>
                </View>
                <View style={overviewStyles.legend}>
                  {segments.map((segment) => (
                    <View key={segment.label} style={overviewStyles.legendRow}>
                      <View style={[overviewStyles.legendDot, { backgroundColor: segment.color }]} />
                      <Text style={{ flex: 1 }}>{segment.label}</Text>
                      <Text style={{ fontWeight: "700" }}>{segment.value}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <View style={{ gap: 10 }}>
                <Text variant="titleMedium" style={{ fontWeight: "700" }}>Bookings by status</Text>
                {segments.map((segment) => (
                  <View key={segment.label} style={overviewStyles.barRow}>
                    <View style={styles.between}>
                      <Text>{segment.label}</Text>
                      <Text style={{ fontWeight: "700" }}>{segment.value}</Text>
                    </View>
                    <View style={[overviewStyles.barTrack, { backgroundColor: theme.colors.surfaceVariant }]}>
                      <View style={[overviewStyles.barFill, { width: `${(segment.value / maxStatusCount) * 100}%`, backgroundColor: segment.color }]} />
                    </View>
                  </View>
                ))}
              </View>

              <View style={overviewStyles.insight}>
                <View style={styles.between}>
                  <Text variant="titleSmall" style={{ fontWeight: "700" }}>Completion rate</Text>
                  <Text style={{ fontWeight: "700" }}>{completionRate}%</Text>
                </View>
                <ProgressBar progress={completionRate / 100} color="#2D9A69" />
                <Text style={styles.mutedSmall}>Revenue reflects paid records: INR {overview.data.revenue.toLocaleString("en-IN")}</Text>
              </View>
            </Card.Content>
          </Card>
          <Text style={styles.mutedSmall}>Connect a payment gateway before accepting live payments.</Text>
        </>
      ) : null}
    </Page>
  );
}

function StatusDonut({ segments, total, trackColor }: { segments: StatusSegment[]; total: number; trackColor: string }) {
  const center = 72;
  const radius = 52;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <Svg width={144} height={144} viewBox="0 0 144 144" accessibilityLabel="Booking status pie chart">
      <Circle cx={center} cy={center} r={radius} fill="none" stroke={trackColor} strokeWidth={strokeWidth} />
      {total ? segments.map((segment) => {
        const arcLength = (segment.value / total) * circumference;
        const dashArray = segment.value === total ? undefined : [arcLength, circumference - arcLength];
        const dashOffset = -offset;
        offset += arcLength;
        return segment.value ? (
          <Circle
            key={segment.label}
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={segment.color}
            strokeWidth={strokeWidth}
            strokeDasharray={dashArray}
            strokeDashoffset={dashOffset}
            rotation={-90}
            origin={`${center},${center}`}
          />
        ) : null;
      }) : null}
    </Svg>
  );
}

const overviewStyles = {
  chartPanel: { flexDirection: "row" as const, alignItems: "center" as const, flexWrap: "wrap" as const, gap: 12 },
  donutWrap: { width: 144, height: 144, alignItems: "center" as const, justifyContent: "center" as const },
  donutCenter: { position: "absolute" as const, top: 0, right: 0, bottom: 0, left: 0, alignItems: "center" as const, justifyContent: "center" as const },
  legend: { flex: 1, minWidth: 140, gap: 10 },
  legendRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  barRow: { gap: 5 },
  barTrack: { height: 10, borderRadius: 5, overflow: "hidden" as const },
  barFill: { height: "100%" as const, borderRadius: 5 },
  insight: { gap: 8, padding: 12, borderRadius: 14, backgroundColor: "#F4F7FF" },
};
