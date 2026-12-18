import { useCallback } from "react";
import { View } from "react-native";
import { Button, Card, Chip, Text, useTheme } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import { NavigationProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { EmptyState, LoadingState, Page, styles as shared } from "../components/Screen";
import { colors } from "../theme";
import type { Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

export function ProviderHomeScreen() {
  const { user } = useAuth();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const jobs = useRequest<{ verificationStatus: string; availability: string; jobs: Booking[] }>("/bookings/provider/jobs");
  useFocusEffect(useCallback(() => { void jobs.reload(true); }, [jobs.reload]));
  const jobList = jobs.data?.jobs || [];
  const activeJobs = jobList.filter((job) => ["Accepted", "In Progress"].includes(job.status));
  const newAssignments = jobList.filter((job) => job.status === "Provider Assigned");
  const completedJobs = jobList.filter((job) => job.status === "Completed");
  const upcomingJobs = jobList
    .filter((job) => !["Completed", "Cancelled"].includes(job.status))
    .sort((a, b) => new Date(a.preferredDate).getTime() - new Date(b.preferredDate).getTime())
    .slice(0, 2);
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
            <Text style={styles.mutedSmall}>{job.city} · {job.pincode} · {new Date(job.preferredDate).toLocaleDateString()} · {job.preferredTime}</Text>
          </Card.Content>
        </Card>
      )) : !jobs.loading && verified ? (
        <EmptyState title="No jobs assigned yet" body="The admin team will notify you when a suitable job is assigned." />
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
