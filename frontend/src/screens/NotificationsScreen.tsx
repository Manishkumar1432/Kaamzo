import { Alert, View } from "react-native";
import { Card, Chip, Text } from "react-native-paper";
import api from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { UserNotification } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

export function NotificationsScreen() {
  const notifications = useRequest<UserNotification[]>("/notifications");
  async function markRead(item: UserNotification) {
    if (item.readAt) return;
    try {
      await api.patch(`/notifications/${item._id}/read`);
      await notifications.reload(true);
    } catch {
      Alert.alert("Update failed", "This notification could not be marked as read. Please try again.");
    }
  }
  return (
    <Page>
      <TopHeader eyebrow="Stay in the loop" title="Notifications" detail="Booking and coordination updates for your account." />
      <ErrorBanner message={notifications.error} retry={() => void notifications.reload(true)} />
      {notifications.loading ? <LoadingState /> : notifications.data?.length ? notifications.data.map((item) => (
        <Card key={item._id} style={[styles.bookingCard, item.readAt ? null : styles.unreadCard]} onPress={() => void markRead(item)}>
          <Card.Content style={{ gap: 5 }}>
            <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>{item.title}</Text>{!item.readAt ? <Chip compact>New</Chip> : null}</View>
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.mutedSmall}>{new Date(item.createdAt).toLocaleString()}</Text>
          </Card.Content>
        </Card>
      )) : <EmptyState title="You're all caught up" body="Booking updates and new messages will appear here." />}
    </Page>
  );
}
