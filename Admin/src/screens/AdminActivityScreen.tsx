import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { Button, Card, Chip, Divider, IconButton, Text, useTheme } from "react-native-paper";
import { createNativeStackNavigator, NativeStackScreenProps } from "@react-navigation/native-stack";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import api, { errorMessage } from "../services/api";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

type ActivityItem = {
  id: string;
  timestamp: string;
  type: "account" | "booking" | "payment" | "provider" | "category" | "notification";
  title: string;
  description: string;
  entityType?: "account" | "booking" | "payment" | "provider" | "category" | "conversation" | "message" | null;
  entityId?: string | null;
};

type ActivityResponse = { events: ActivityItem[] };
type ActivityStackParamList = {
  ActivityFeed: undefined;
  ActivityDetail: { event: ActivityItem };
};
const ActivityStack = createNativeStackNavigator<ActivityStackParamList>();

type ActivityBooking = {
  id: string;
  bookingId: string;
  category?: { name?: string } | null;
  description: string;
  address: string;
  city?: string;
  landmark?: string;
  pincode: string;
  preferredDate: string;
  preferredTime: string;
  imageUrl?: string;
  status: string;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string | null;
  customer?: { name?: string; email?: string; phone?: string } | null;
  provider?: { name?: string; email?: string; phone?: string } | null;
  contactSharingAuthorized?: boolean;
  contactSharingAuthorizedAt?: string | null;
  customerSatisfied?: boolean | null;
  customerRating?: number | null;
  customerReview?: string;
  feedbackSubmittedAt?: string | null;
};

const activityIcons: Record<ActivityItem["type"], keyof typeof Ionicons.glyphMap> = {
  account: "person-add-outline",
  booking: "receipt-outline",
  payment: "card-outline",
  provider: "people-outline",
  category: "pricetags-outline",
  notification: "notifications-outline",
};

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function AdminActivityNavigator() {
  return (
    <ActivityStack.Navigator screenOptions={{ headerShown: false }}>
      <ActivityStack.Screen name="ActivityFeed" component={ActivityFeedScreen} />
      <ActivityStack.Screen name="ActivityDetail" component={ActivityEventDetail} />
    </ActivityStack.Navigator>
  );
}

function ActivityFeedScreen({ navigation }: NativeStackScreenProps<ActivityStackParamList, "ActivityFeed">) {
  const theme = useTheme();
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [pickerVisible, setPickerVisible] = useState(false);
  const selectedDateKey = dateKey(selectedDate);
  const activity = useRequest<ActivityResponse>(
    `/admin/activity?date=${selectedDateKey}&timezoneOffset=${selectedDate.getTimezoneOffset()}`,
    [selectedDateKey],
  );
  const activityError = activity.error === "Endpoint not found"
    ? "Daily activity is not available on this backend yet. Deploy the latest backend and retry."
    : activity.error;

  function shiftDate(days: number) {
    setSelectedDate((current) => {
      const next = new Date(current);
      next.setDate(next.getDate() + days);
      return next;
    });
  }

  function onDateChange(event: DateTimePickerEvent, date?: Date) {
    setPickerVisible(false);
    if (event.type === "set" && date) setSelectedDate(date);
  }

  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Daily activity" detail="Tap an event to view its full details." />
      <Card style={styles.bookingCard}>
        <Card.Content style={{ gap: 10 }}>
          <View style={styles.between}>
            <IconButton icon="chevron-left" accessibilityLabel="Previous day" onPress={() => shiftDate(-1)} />
            <View style={{ flex: 1, alignItems: "center" }}>
              <Text variant="titleMedium" style={{ fontWeight: "700" }}>
                {selectedDate.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
              </Text>
              <Text style={styles.mutedSmall}>
                {activityError ? "Activity unavailable" : `${activity.data?.events.length ?? 0} events`}
              </Text>
            </View>
            <IconButton icon="chevron-right" accessibilityLabel="Next day" onPress={() => shiftDate(1)} />
          </View>
          <View style={styles.between}>
            <Button mode="outlined" icon="calendar" onPress={() => setPickerVisible(true)}>Choose date</Button>
            <Button compact onPress={() => setSelectedDate(new Date())}>Today</Button>
          </View>
        </Card.Content>
      </Card>
      {pickerVisible ? (
        <DateTimePicker value={selectedDate} mode="date" display="default" onChange={onDateChange} />
      ) : null}
      <ErrorBanner message={activityError} retry={() => void activity.reload(true)} />
      {activity.loading ? <LoadingState /> : activity.data?.events.length ? (
        <View style={{ gap: 10 }}>
          {activity.data.events.map((item) => (
            <Card
              key={item.id}
              style={styles.bookingCard}
              onPress={() => navigation.navigate("ActivityDetail", { event: item })}
            >
              <Card.Content style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <View style={{
                  width: 40,
                  height: 40,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: theme.colors.primaryContainer,
                }}>
                  <Ionicons name={activityIcons[item.type]} size={20} color={theme.colors.primary} />
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="titleSmall" style={{ fontWeight: "700" }}>{item.title}</Text>
                  <Text>{item.description}</Text>
                  <Text style={styles.mutedSmall}>
                    {new Date(item.timestamp).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.colors.onSurfaceVariant} />
              </Card.Content>
            </Card>
          ))}
        </View>
      ) : !activity.error ? (
        <EmptyState title="No activity on this date" body="Choose another date to view that day's activity." />
      ) : null}
    </Page>
  );
}

function ActivityEventDetail({ route, navigation }: NativeStackScreenProps<ActivityStackParamList, "ActivityDetail">) {
  const { event } = route.params;
  const [booking, setBooking] = useState<ActivityBooking | null>(null);
  const [loading, setLoading] = useState(Boolean(event.entityType === "booking" && event.entityId));
  const [error, setError] = useState("");
  const isBookingEvent = event.entityType === "booking" && Boolean(event.entityId);

  useEffect(() => {
    if (!isBookingEvent || !event.entityId) return;
    let active = true;
    setLoading(true);
    setError("");
    api.get<ActivityBooking>(`/bookings/${event.entityId}`)
      .then((response) => { if (active) setBooking(response.data); })
      .catch((requestError: unknown) => { if (active) setError(errorMessage(requestError)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [event.entityId, isBookingEvent]);

  const requestedAddress = booking
    ? [booking.address, booking.landmark, booking.city, booking.pincode].filter(Boolean).join(", ")
    : "";

  return (
    <Page>
      <View style={styles.between}>
        <IconButton icon="arrow-left" accessibilityLabel="Back to activity" onPress={() => navigation.goBack()} />
        <Text variant="titleLarge" style={{ flex: 1, fontWeight: "700" }}>Activity details</Text>
      </View>
      <Card style={styles.bookingCard}>
        <Card.Content style={{ gap: 8 }}>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>{event.title}</Text>
          <Text>{event.description}</Text>
          <Text style={styles.mutedSmall}>{new Date(event.timestamp).toLocaleString()}</Text>
        </Card.Content>
      </Card>
      <ErrorBanner message={error} />
      {loading ? <LoadingState /> : null}
      {booking ? (
        <>
          <Card style={styles.bookingCard}>
            <Card.Content style={{ gap: 12 }}>
              <View style={styles.between}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text variant="labelLarge" style={styles.eyebrow}>{booking.bookingId}</Text>
                  <Text variant="titleLarge" style={{ fontWeight: "700" }}>{booking.category?.name || "Home service"}</Text>
                </View>
                <Chip compact>{booking.status}</Chip>
              </View>
              <Divider />
              <ActivityDetailRow label="Requested by" value={booking.customer?.name} />
              <ActivityDetailRow label="Customer email" value={booking.customer?.email} />
              <ActivityDetailRow label="Customer phone" value={booking.customer?.phone} />
              <ActivityDetailRow label="Request created" value={new Date(booking.createdAt).toLocaleString()} />
              <ActivityDetailRow label="Last updated" value={booking.updatedAt ? new Date(booking.updatedAt).toLocaleString() : undefined} />
              <ActivityDetailRow label="Completed at" value={booking.completedAt ? new Date(booking.completedAt).toLocaleString() : undefined} />
              <ActivityDetailRow label="Preferred service time" value={`${new Date(booking.preferredDate).toLocaleDateString()} · ${booking.preferredTime}`} />
            </Card.Content>
          </Card>
          <Card style={styles.bookingCard}>
            <Card.Content style={{ gap: 12 }}>
              <Text variant="titleMedium" style={{ fontWeight: "700" }}>Service details</Text>
              <Divider />
              <ActivityDetailRow label="Description" value={booking.description} />
              <ActivityDetailRow label="Service address" value={requestedAddress} />
              <ActivityDetailRow label="Assigned provider" value={booking.provider?.name} />
              <ActivityDetailRow label="Provider phone" value={booking.provider?.phone} />
              {booking.imageUrl ? <Image source={{ uri: booking.imageUrl }} style={detailStyles.image} /> : null}
              <ActivityDetailRow label="Contact sharing" value={booking.contactSharingAuthorized ? "Authorized" : "Not authorized"} />
            </Card.Content>
          </Card>
          {booking.feedbackSubmittedAt ? (
            <Card style={styles.bookingCard}>
              <Card.Content style={{ gap: 10 }}>
                <Text variant="titleMedium" style={{ fontWeight: "700" }}>Customer feedback</Text>
                <Divider />
                <ActivityDetailRow label="Submitted at" value={new Date(booking.feedbackSubmittedAt).toLocaleString()} />
                <ActivityDetailRow label="Rating" value={booking.customerRating ? `${booking.customerRating}/5` : undefined} />
                <ActivityDetailRow label="Review" value={booking.customerReview} />
              </Card.Content>
            </Card>
          ) : null}
        </>
      ) : !loading && !error ? (
        <EmptyState
          title="No linked record details"
          body="This activity entry does not have a detailed record attached."
        />
      ) : null}
    </Page>
  );
}

function ActivityDetailRow({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <View style={{ gap: 2 }}>
      <Text variant="labelMedium" style={{ fontWeight: "700" }}>{label}</Text>
      <Text>{value}</Text>
    </View>
  );
}

const detailStyles = {
  image: { width: "100%" as const, height: 180, borderRadius: 14 },
};
