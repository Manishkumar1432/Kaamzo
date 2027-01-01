import { useCallback } from "react";
import { View } from "react-native";
import { Button, Card, Chip, Text, useTheme } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import { NavigationProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { EmptyState, LoadingState, Page, styles as shared } from "../components/Screen";
import { colors } from "../theme";
import type { Booking, ProviderPaymentSummary, UserNotification } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

function formatCurrency(amount: number, currency: string) {
  const formattedAmount = amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "INR" ? `₹${formattedAmount}` : `${formattedAmount} ${currency}`;
}

function jobUpdatedAt(booking: Booking) {
  const timestamp = Date.parse(booking.updatedAt || "");
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function ProviderHomeScreen() {
  const { user } = useAuth();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const jobs = useRequest<{ verificationStatus: string; availability: string; rating?: { average?: number | null; count?: number }; jobs: Booking[] }>("/bookings/provider/jobs");
  const notifications = useRequest<UserNotification[]>("/notifications");
  const earnings = useRequest<ProviderPaymentSummary>("/payments/provider/summary");
  useFocusEffect(useCallback(() => {
    void jobs.reload(true);
    void notifications.reload(true);
    void earnings.reload(true);
  }, [jobs.reload, notifications.reload, earnings.reload]));
  const jobList = jobs.data?.jobs || [];
  const activeJobs = jobList.filter((job) => ["Accepted", "In Progress"].includes(job.status));
  const newAssignments = jobList.filter((job) => job.status === "Provider Assigned");
  const completedJobs = jobList.filter((job) => job.status === "Completed");
  const ratingCountValue = jobs.data?.rating?.count;
  const ratingCount = typeof ratingCountValue === "number" ? ratingCountValue : 0;
  const average = jobs.data?.rating?.average;
  const averageRating = ratingCount && typeof average === "number" ? average.toFixed(1) : null;
  const upcomingJobs = jobList
    .filter((job) => !["Completed", "Cancelled"].includes(job.status))
    .sort((a, b) => {
      const aIsNew = a.status === "Provider Assigned";
      const bIsNew = b.status === "Provider Assigned";
      if (aIsNew !== bIsNew) return aIsNew ? -1 : 1;
      if (aIsNew) return jobUpdatedAt(b) - jobUpdatedAt(a);
      return new Date(a.preferredDate).getTime() - new Date(b.preferredDate).getTime();
    })
    .slice(0, 2);
  const recentNotifications = notifications.data?.slice(0, 2) || [];
  const unreadNotifications = notifications.data?.filter((item) => !item.readAt).length || 0;
  const verified = jobs.data?.verificationStatus === "verified";
  const available = jobs.data?.availability === "available";

  return (
    <Page>
      <TopHeader
        eyebrow="Provider workspace"
        title={`Welcome, ${user?.name.split(" ")[0] || "there"}`}
        detail="Your jobs and service activity, all in one place."
      />
      <Card style={styles.providerHero}>
        <Card.Content style={{ gap: 12 }}>
          <View style={styles.between}>
            <View style={{ flex: 1 }}>
              <Text variant="titleLarge" style={styles.providerHeroTitle}>Your work, made simpler</Text>
              <Text style={styles.providerHeroText}>New assignments are coordinated by the Kaamzo admin team.</Text>
            </View>
            <View style={styles.providerIconBadge}><Ionicons name="briefcase-outline" size={25} color="#FFFFFF" /></View>
          </View>
          <View style={styles.inline}>
            <Chip compact style={verified ? styles.verifiedChip : styles.pendingChip} textStyle={{ color: verified ? "#155E36" : "#6B4E00" }}>
              {verified ? "Verified provider" : "Verification pending"}
            </Chip>
            {verified ? <Chip compact style={available ? styles.providerAvailableChip : styles.providerUnavailableChip} textStyle={{ color: available ? "#155E36" : "#6B4E00" }}>
              {available ? "Available" : "Unavailable"}
            </Chip> : null}
          </View>
          {!verified ? <Text style={styles.providerHeroText}>The admin team will review your profile before assigning jobs.</Text> : null}
        </Card.Content>
      </Card>

      <View style={styles.between}>
        <Text variant="titleMedium" style={shared.heading}>Job overview</Text>
        <Button compact icon="refresh" loading={jobs.refreshing} onPress={() => void jobs.reload(true)}>Refresh</Button>
      </View>
      <ErrorBanner message={jobs.error} retry={() => void jobs.reload(true)} />
      <ErrorBanner message={notifications.error} retry={() => void notifications.reload(true)} />
      <ErrorBanner message={earnings.error} retry={() => void earnings.reload(true)} />
      {jobs.loading ? <LoadingState /> : (
        <View style={styles.metrics}>
          <Card style={styles.metric}><Card.Content>
            <Text variant="headlineSmall" style={styles.metricValue}>{newAssignments.length}</Text>
            <Text style={styles.mutedSmall}>New assignments</Text>
          </Card.Content></Card>
          <Card style={styles.metric}><Card.Content>
            <Text variant="headlineSmall" style={styles.metricValue}>{activeJobs.length}</Text>
            <Text style={styles.mutedSmall}>Active jobs</Text>
          </Card.Content></Card>
          <Card style={styles.metric}><Card.Content>
            <Text variant="headlineSmall" style={styles.metricValue}>{completedJobs.length}</Text>
            <Text style={styles.mutedSmall}>Completed</Text>
          </Card.Content></Card>
          <Card style={styles.metric}><Card.Content>
            <Text variant="headlineSmall" style={styles.metricValue}>{averageRating ? `${averageRating} ★` : "—"}</Text>
            <Text style={styles.mutedSmall}>{ratingCount} customer ratings</Text>
          </Card.Content></Card>
        </View>
      )}

      <View style={styles.between}>
        <Text variant="titleMedium" style={shared.heading}>Upcoming jobs</Text>
        <Button compact onPress={() => navigation.navigate("Jobs")}>All jobs</Button>
      </View>
      {jobs.loading ? null : upcomingJobs.length ? upcomingJobs.map((job) => (
        <Card key={job.id} style={styles.bookingCard}>
          <Card.Content style={{ gap: 7 }}>
            <View style={styles.between}>
              <Text variant="titleMedium" style={{ fontWeight: "700" }}>{job.category?.name || "Home service"}</Text>
              <Chip compact style={[styles.statusChip, { backgroundColor: theme.colors.primaryContainer }]} textStyle={{ color: theme.colors.onPrimaryContainer }}>{job.status}</Chip>
            </View>
            <Text style={styles.eyebrow}>{job.bookingId}</Text>
            <Text numberOfLines={2} style={styles.body}>{job.description}</Text>
            <Text style={styles.mutedSmall}>{job.landmark || job.city} · {job.pincode} · {new Date(job.preferredDate).toLocaleDateString()} · {job.preferredTime}</Text>
          </Card.Content>
        </Card>
      )) : !jobs.loading && verified ? (
        <EmptyState title="No jobs assigned yet" body="The admin team will notify you when a suitable job is assigned." />
      ) : null}

      <View style={styles.between}>
        <Text variant="titleMedium" style={shared.heading}>Earnings and payments</Text>
        <Button compact icon="refresh" loading={earnings.refreshing} onPress={() => void earnings.reload(true)}>Refresh</Button>
      </View>
      {earnings.loading ? <LoadingState /> : earnings.data?.totals.length ? earnings.data.totals.map((total) => (
        <Card key={total.currency} style={styles.bookingCard}>
          <Card.Content style={{ gap: 7 }}>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>Paid earnings</Text>
            <Text variant="headlineSmall" style={styles.metricValue}>{formatCurrency(total.paidAmount, total.currency)}</Text>
            <Text style={styles.mutedSmall}>{total.paidCount} paid customer payments</Text>
            <Text style={styles.body}>Awaiting payment: {formatCurrency(total.pendingAmount, total.currency)} ({total.pendingCount})</Text>
          </Card.Content>
        </Card>
      )) : !earnings.error ? (
        <Card style={styles.bookingCard}>
          <Card.Content style={{ gap: 5 }}>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>No payment records yet</Text>
            <Text style={styles.mutedSmall}>Payments will appear here after they are recorded for your assigned jobs.</Text>
          </Card.Content>
        </Card>
      ) : null}
      <Text style={styles.mutedSmall}>Earnings use the full customer payment amount. Bank transfer status is not tracked here.</Text>

      <View style={styles.between}>
        <Text variant="titleMedium" style={shared.heading}>Recent updates</Text>
        <Button compact onPress={() => navigation.navigate("Notifications")}>
          {unreadNotifications ? `${unreadNotifications} unread` : "All alerts"}
        </Button>
      </View>
      {notifications.loading ? null : recentNotifications.length ? recentNotifications.map((item) => (
        <Card key={item._id} style={[styles.bookingCard, !item.readAt ? styles.unreadCard : null]} onPress={() => navigation.navigate("Notifications")}>
          <Card.Content style={{ gap: 5 }}>
            <View style={styles.between}>
              <Text variant="titleMedium" style={{ fontWeight: "700" }}>{item.title}</Text>
              {!item.readAt ? <Chip compact>New</Chip> : null}
            </View>
            <Text numberOfLines={2} style={styles.body}>{item.body}</Text>
          </Card.Content>
        </Card>
      )) : !notifications.error ? (
        <EmptyState title="No new updates" body="Job assignments and status updates will appear here." />
      ) : null}

      <View style={styles.profileQuickGrid}>
        <Card style={styles.profileQuickCard} onPress={() => navigation.navigate("Messages")}>
          <Card.Content style={styles.profileQuickContent}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.primary} />
            <Text variant="labelLarge" style={{ flex: 1 }}>Talk to admin</Text>
            <Ionicons name="chevron-forward" size={18} color="#98A2B3" />
          </Card.Content>
        </Card>
        <Card style={styles.profileQuickCard} onPress={() => navigation.navigate("Profile")}>
          <Card.Content style={styles.profileQuickContent}>
            <Ionicons name="person-circle-outline" size={22} color={colors.primary} />
            <Text variant="labelLarge" style={{ flex: 1 }}>Update profile</Text>
            <Ionicons name="chevron-forward" size={18} color="#98A2B3" />
          </Card.Content>
        </Card>
      </View>
    </Page>
  );
}
