import { useCallback, useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, SegmentedButtons, Text, TextInput } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

type DateFilter = "all" | "upcoming" | "past";
type JobsView = "list" | "schedule";

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function bookingDateKey(value: string) {
  const isoDate = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
  if (isoDate) return isoDate;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateKey(date);
}

function formatBookingDate(value: string) {
  const key = bookingDateKey(value);
  if (!key) return "Date unavailable";
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function jobUpdatedAt(booking: Booking) {
  const timestamp = Date.parse(booking.updatedAt || "");
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function ProviderJobsScreen() {
  const result = useRequest<{ verificationStatus: string; availability: string; jobs: Booking[] }>("/bookings/provider/jobs");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [view, setView] = useState<JobsView>("list");
  const [completionBookingId, setCompletionBookingId] = useState("");
  const [chargedAmount, setChargedAmount] = useState("");
  const [savingBookingId, setSavingBookingId] = useState("");
  useFocusEffect(useCallback(() => { void result.reload(true); }, [result.reload]));

  async function update(booking: Booking, status: string, providerChargedAmount?: number) {
    setError("");
    setSavingBookingId(booking.id);
    try {
      await api.patch(`/bookings/provider/jobs/${booking.id}/status`, {
        status,
        ...(providerChargedAmount !== undefined ? { providerChargedAmount } : {}),
      });
      if (status === "Completed") {
        setCompletionBookingId("");
        setChargedAmount("");
      }
      await result.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setSavingBookingId(""); }
  }
  if (result.loading) return <LoadingState />;
  const data = result.data;
  const jobs = data?.jobs || [];
  const todayKey = localDateKey(new Date());
  const statusOptions = ["all", ...new Set(jobs.map((booking) => booking.status))];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filteredJobs = jobs
    .filter((booking) => {
      if (statusFilter !== "all" && booking.status !== statusFilter) return false;
      const dateKey = bookingDateKey(booking.preferredDate);
      if (dateFilter === "upcoming" && (!dateKey || dateKey < todayKey)) return false;
      if (dateFilter === "past" && (!dateKey || dateKey >= todayKey)) return false;
      if (!normalizedQuery) return true;
      const searchable = [
        booking.bookingId,
        booking.category?.name,
        booking.description,
        booking.address,
        booking.landmark,
        booking.city,
        booking.pincode,
        booking.status,
      ].join(" ").toLocaleLowerCase();
      return searchable.includes(normalizedQuery);
    })
    .sort((a, b) => (bookingDateKey(a.preferredDate) || "9999-12-31").localeCompare(bookingDateKey(b.preferredDate) || "9999-12-31"));
  const stackedJobs = [...filteredJobs].sort((a, b) => {
    const aIsNew = a.status === "Provider Assigned";
    const bIsNew = b.status === "Provider Assigned";
    if (aIsNew !== bIsNew) return aIsNew ? -1 : 1;
    if (aIsNew) return jobUpdatedAt(b) - jobUpdatedAt(a);
    return (bookingDateKey(a.preferredDate) || "9999-12-31").localeCompare(bookingDateKey(b.preferredDate) || "9999-12-31");
  });
  const scheduleGroups = filteredJobs.reduce<Array<{ key: string; label: string; jobs: Booking[] }>>((groups, booking) => {
    const key = bookingDateKey(booking.preferredDate) || "unknown";
    const lastGroup = groups[groups.length - 1];
    if (lastGroup?.key === key) lastGroup.jobs.push(booking);
    else groups.push({ key, label: key === "unknown" ? "Date unavailable" : formatBookingDate(booking.preferredDate), jobs: [booking] });
    return groups;
  }, []);

  function renderJob(booking: Booking) {
    const amountValue = Number(chargedAmount);
    const validChargedAmount = Number.isFinite(amountValue) && amountValue > 0 && amountValue <= 10_000_000;
    return (
      <Card key={booking.id} style={styles.bookingCard}><Card.Content style={{ gap: 9 }}>
        <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>{booking.category?.name || "Home service"}</Text><Chip compact>{booking.status}</Chip></View>
        <Text style={styles.eyebrow}>{booking.bookingId}</Text><Text>{booking.description}</Text>
        <Text style={styles.mutedSmall}>{booking.address}, {booking.landmark || booking.city} · {booking.pincode}</Text>
        {booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name}{booking.customer.phone ? ` · ${booking.customer.phone}` : " · contact via admin"}</Text> : <Text style={styles.mutedSmall}>Coordinate with the admin for customer communication.</Text>}
        <Text style={styles.mutedSmall}>{formatBookingDate(booking.preferredDate)} · {booking.preferredTime}</Text>
        {booking.providerChargedAmount != null ? <Text style={styles.body}>Amount charged: INR {booking.providerChargedAmount.toFixed(2)}</Text> : null}
        {typeof booking.customerRating === "number" ? <Text style={styles.body}>Customer rating: {booking.customerRating}/5 ★</Text> : null}
        {booking.customerReview ? <Text style={styles.body}>Customer review: {booking.customerReview}</Text> : null}
        {booking.status === "Provider Assigned" ? <Button mode="contained" disabled={Boolean(savingBookingId)} loading={savingBookingId === booking.id} onPress={() => void update(booking, "Accepted")}>Accept job</Button> : null}
        {booking.status === "Accepted" ? <Button mode="contained" disabled={Boolean(savingBookingId)} loading={savingBookingId === booking.id} onPress={() => void update(booking, "In Progress")}>Start job</Button> : null}
        {booking.status === "In Progress" ? completionBookingId === booking.id ? (
          <View style={{ gap: 8 }}>
            <TextInput
              mode="outlined"
              label="Amount charged (INR) · required"
              value={chargedAmount}
              onChangeText={setChargedAmount}
              keyboardType="decimal-pad"
            />
            <Text style={styles.mutedSmall}>Enter the final service charge before completing this job.</Text>
            <Button
              mode="contained"
              disabled={!validChargedAmount || Boolean(savingBookingId)}
              loading={savingBookingId === booking.id}
              onPress={() => void update(booking, "Completed", amountValue)}
            >
              Confirm amount & complete
            </Button>
            <Button
              disabled={Boolean(savingBookingId)}
              onPress={() => { setCompletionBookingId(""); setChargedAmount(""); }}
            >
              Cancel
            </Button>
          </View>
        ) : (
          <Button
            mode="contained"
            disabled={Boolean(savingBookingId)}
            onPress={() => { setCompletionBookingId(booking.id); setChargedAmount(""); }}
          >
            Mark completed
          </Button>
        ) : null}
      </Card.Content></Card>
    );
  }

  return (
    <Page>
      <TopHeader eyebrow="Provider workspace" title="Your jobs" detail={data?.verificationStatus === "verified" ? "Admin-assigned jobs, coordinated through Kaamzo." : "Your provider profile is awaiting admin verification."} />
      <Button compact icon="refresh" loading={result.refreshing} onPress={() => void result.reload(true)}>Refresh jobs</Button>
      <ErrorBanner message={error || result.error} retry={() => void result.reload(true)} />
      {data?.verificationStatus !== "verified" ? <EmptyState title="Verification in progress" body="You will receive job assignments after the admin team verifies your profile." /> : null}
      <TextInput
        mode="outlined"
        label="Search jobs"
        placeholder="Service, booking ID, or location"
        value={query}
        onChangeText={setQuery}
        left={<TextInput.Icon icon="magnify" />}
      />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
        {statusOptions.map((status) => (
          <Chip key={status} compact selected={statusFilter === status} onPress={() => setStatusFilter(status)}>
            {status === "all" ? "All statuses" : status === "Provider Assigned" ? "New" : status}
          </Chip>
        ))}
      </View>
      <SegmentedButtons
        value={dateFilter}
        onValueChange={(value) => setDateFilter(value as DateFilter)}
        buttons={[
          { value: "all", label: "Any date" },
          { value: "upcoming", label: "Upcoming" },
          { value: "past", label: "Past" },
        ]}
      />
      <SegmentedButtons
        value={view}
        onValueChange={(value) => setView(value as JobsView)}
        buttons={[
          { value: "list", label: "Job list", icon: "format-list-bulleted" },
          { value: "schedule", label: "Schedule", icon: "calendar-month" },
        ]}
      />
      {filteredJobs.length ? view === "list"
        ? stackedJobs.map(renderJob)
        : scheduleGroups.map((group) => (
          <View key={group.key} style={{ gap: 8 }}>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>{group.label}</Text>
            {group.jobs.map(renderJob)}
          </View>
        ))
        : data?.verificationStatus === "verified"
          ? <EmptyState title={jobs.length ? "No matching jobs" : "No assigned jobs yet"} body={jobs.length ? "Try changing the search or filters." : "New jobs will appear after the admin team assigns them to you."} />
          : null}
    </Page>
  );
}
