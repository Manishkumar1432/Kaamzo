import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Card, Divider, List, ProgressBar, Text, TextInput, useTheme } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import api, { errorMessage } from "../services/api";
import { LoadingState, Page } from "../components/Screen";
import { useAppRefresh } from "../context/AppRefreshContext";
import type { AdminRequestStatusFilter, AdminTabsParamList, Booking, Category, CustomerSummary, ProviderProfile } from "./screenTypes";
import { BookingCard, useRequest, TopHeader, ErrorBanner, styles } from "./shared";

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
type AdminSearchResponse = {
  customers: Array<CustomerSummary & { address?: string; city?: string; pincode?: string }>;
  providers: ProviderProfile[];
  bookings: Booking[];
  services: Array<Category & { description?: string; slug?: string }>;
  hasMore: { customers: boolean; providers: boolean; bookings: boolean; services: boolean };
};
type SearchResultItem = { key: string; title: string; description: string };

export function AdminOverviewScreen() {
  const { refreshAll } = useAppRefresh();
  const theme = useTheme();
  const navigation = useNavigation<BottomTabNavigationProp<AdminTabsParamList, "Overview">>();
  const overview = useRequest<OverviewStats>("/admin/overview");
  const requests = useRequest<Booking[]>("/admin/bookings");
  const [searchText, setSearchText] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [searchRetry, setSearchRetry] = useState(0);
  const [searchResults, setSearchResults] = useState<AdminSearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  useFocusEffect(useCallback(() => { void requests.reload(true); }, [requests.reload]));
  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearchTerm(searchText.trim());
      setSearchPage(1);
    }, 300);
    return () => clearTimeout(timeout);
  }, [searchText]);
  useEffect(() => {
    if (searchTerm.length < 2) {
      setSearchResults(null);
      setSearchError("");
      setSearchLoading(false);
      return;
    }

    let current = true;
    setSearchLoading(true);
    setSearchError("");
    if (searchPage === 1) setSearchResults(null);
    api.get<AdminSearchResponse>(`/admin/search?q=${encodeURIComponent(searchTerm)}&page=${searchPage}`)
      .then((response) => {
        if (!current) return;
        setSearchResults((previous) => searchPage === 1 || !previous ? response.data : {
          ...response.data,
          customers: [...previous.customers, ...response.data.customers],
          providers: [...previous.providers, ...response.data.providers],
          bookings: [...previous.bookings, ...response.data.bookings],
          services: [...previous.services, ...response.data.services],
        });
      })
      .catch((reason: unknown) => {
        if (current) setSearchError(errorMessage(reason));
      })
      .finally(() => {
        if (current) setSearchLoading(false);
      });
    return () => { current = false; };
  }, [searchTerm, searchPage, searchRetry]);
  const latestRequests = (requests.data || [])
    .filter((booking) => booking.status === "Pending" || booking.status === "Under Review")
    .slice(0, 2);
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
  const requestFilters: Record<string, AdminRequestStatusFilter> = {
    "All bookings": "all",
    "Pending requests": "pending",
    "Active jobs": "active",
    Completed: "completed",
    Cancelled: "cancelled",
  };

  function openMetric(label: string) {
    if (label === "Customers") {
      navigation.getParent()?.navigate("AdminCustomers");
      return;
    }
    if (label === "Providers") {
      navigation.getParent()?.navigate("Providers");
      return;
    }
    if (label === "Revenue (INR)") {
      navigation.getParent()?.navigate("AdminPayments");
      return;
    }
    const statusFilter = requestFilters[label];
    if (statusFilter) navigation.navigate("Requests", { statusFilter });
  }

  const searchSections: Array<{ title: string; hasMore: boolean; items: SearchResultItem[] }> = searchResults ? [
    {
      title: "Customers",
      hasMore: searchResults.hasMore.customers,
      items: searchResults.customers.map((customer) => ({
        key: customer.id,
        title: customer.name,
        description: [customer.email, customer.phone, customer.address, customer.city, customer.pincode ? `Pincode ${customer.pincode}` : ""].filter(Boolean).join(" · "),
      })),
    },
    {
      title: "Service providers",
      hasMore: searchResults.hasMore.providers,
      items: searchResults.providers.map((provider) => ({
        key: provider.userId._id,
        title: provider.userId.name,
        description: [
          provider.userId.phone,
          provider.userId.email,
          provider.categoryIds.map((category) => category.name).join(", "),
          provider.pincode ? `Pincode ${provider.pincode}` : "",
          provider.verificationStatus,
        ].filter(Boolean).join(" · "),
      })),
    },
    {
      title: "Bookings and requests",
      hasMore: searchResults.hasMore.bookings,
      items: searchResults.bookings.map((booking) => ({
        key: booking.id,
        title: booking.bookingId,
        description: [
          booking.category?.name,
          booking.status,
          booking.customer?.name,
          booking.provider?.name,
          booking.preferredDate ? new Date(booking.preferredDate).toLocaleDateString() : "",
          booking.preferredTime,
          booking.pincode,
          booking.address,
          booking.description,
        ].filter(Boolean).join(" · "),
      })),
    },
    {
      title: "Services",
      hasMore: searchResults.hasMore.services,
      items: searchResults.services.map((service) => ({
        key: service._id,
        title: service.name,
        description: service.description || service.slug || "Service category",
      })),
    },
  ] : [];
  const hasSearchMatches = searchSections.some((section) => section.items.length > 0);
  const isSearchDebouncing = searchText.trim() !== searchTerm;

  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Operations overview" detail="A live snapshot of service requests and fulfillment." />
      <TextInput
        mode="outlined"
        label="Search customers, providers, bookings, services"
        value={searchText}
        onChangeText={setSearchText}
        autoCapitalize="none"
        left={<TextInput.Icon icon="magnify" />}
        right={searchText ? <TextInput.Icon icon="close" onPress={() => setSearchText("")} /> : undefined}
      />
      {searchText.trim() ? (
        <View style={{ gap: 8 }}>
          {searchTerm.length < 2 ? (
            <Text style={styles.mutedSmall}>Enter at least 2 characters to search customers, providers, bookings and services.</Text>
          ) : null}
          {searchError ? <ErrorBanner message={searchError} retry={() => setSearchRetry((retry) => retry + 1)} /> : null}
          {isSearchDebouncing && searchTerm.length >= 2 || searchLoading ? (
            <Text style={styles.mutedSmall}>Searching all matching records…</Text>
          ) : null}
          {!isSearchDebouncing && searchResults ? searchSections.map((section) => section.items.length ? (
            <View key={section.title} style={{ gap: 4 }}>
              <Text variant="titleSmall" style={{ fontWeight: "700" }}>
                {section.title}{section.hasMore ? ` (${section.items.length}+)` : ` (${section.items.length})`}
              </Text>
              <Card style={styles.bookingCard}>
                <Card.Content style={{ paddingVertical: 0 }}>
                  {section.items.map((item, index) => (
                    <View key={item.key}>
                      <List.Item
                        title={item.title}
                        description={item.description}
                        titleNumberOfLines={1}
                        descriptionNumberOfLines={3}
                      />
                      {index < section.items.length - 1 ? <Divider /> : null}
                    </View>
                  ))}
                </Card.Content>
              </Card>
            </View>
          ) : null) : null}
          {!isSearchDebouncing && !searchLoading && !searchError && !hasSearchMatches ? (
            <Text style={styles.mutedSmall}>No matching records found.</Text>
          ) : null}
          {!isSearchDebouncing && searchSections.some((section) => section.hasMore) ? (
            <Button
              mode="outlined"
              loading={searchLoading}
              disabled={searchLoading}
              onPress={() => setSearchPage((page) => page + 1)}
            >
              Load more results
            </Button>
          ) : null}
        </View>
      ) : null}
      <View style={styles.between}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Overview data</Text>
        <Button mode="outlined" icon="refresh" compact onPress={refreshAll}>Refresh All</Button>
      </View>
      <ErrorBanner message={overview.error} retry={() => void overview.reload(true)} />
      {overview.loading ? <LoadingState /> : overview.data ? (
        <>
          <View style={styles.metrics}>{items.map(([label, count]) => (
            <Card key={label} style={styles.metric} onPress={() => openMetric(String(label))}>
              <Card.Content style={{ paddingHorizontal: 8, paddingVertical: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text
                    variant="headlineSmall"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.metricValue, { flexShrink: 1 }]}
                  >
                    {count ?? 0}
                  </Text>
                  <Text style={[styles.mutedSmall, { flex: 1 }]}>{label}</Text>
                </View>
              </Card.Content>
            </Card>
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
      <View style={{ gap: 10 }}>
        <View style={styles.between}>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>Latest new requests</Text>
          <Button compact icon="refresh" loading={requests.refreshing} onPress={() => void requests.reload(true)}>Refresh</Button>
        </View>
        <ErrorBanner message={requests.error} retry={() => void requests.reload(true)} />
        {requests.loading ? <LoadingState /> : latestRequests.length ? latestRequests.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            admin
            onChanged={() => void requests.reload(true)}
          />
        )) : !requests.error ? <Text style={styles.mutedSmall}>No new requests to show.</Text> : null}
      </View>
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
