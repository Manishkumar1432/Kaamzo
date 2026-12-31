import { useState } from "react";
import { View } from "react-native";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { Button, Card, IconButton, Text, useTheme } from "react-native-paper";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

type ActivityItem = {
  id: string;
  timestamp: string;
  type: "account" | "booking" | "payment" | "provider" | "category" | "notification";
  title: string;
  description: string;
};

type ActivityResponse = { events: ActivityItem[] };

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

export function AdminActivityScreen() {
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
      <TopHeader eyebrow="Admin workspace" title="Daily activity" detail="A timeline of account, service, provider, and payment events." />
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
            <Card key={item.id} style={styles.bookingCard}>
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
