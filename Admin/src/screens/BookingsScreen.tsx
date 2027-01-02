import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Card, Menu, Text, TextInput } from "react-native-paper";
import { BottomTabScreenProps } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { AdminRequestStatusFilter, AdminTabsParamList, Category, Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, BookingCard, styles } from "./shared";

type ScreenProps = BottomTabScreenProps<AdminTabsParamList, "Requests">;
const statusFilterLabels: Record<AdminRequestStatusFilter, string> = {
  all: "All bookings",
  pending: "Pending requests",
  active: "Active jobs",
  completed: "Completed bookings",
  cancelled: "Cancelled bookings",
};

function matchesStatusFilter(status: string, filter: AdminRequestStatusFilter): boolean {
  if (filter === "pending") return status === "Pending" || status === "Under Review";
  if (filter === "active") return ["Provider Assigned", "Accepted", "In Progress"].includes(status);
  if (filter === "completed") return status === "Completed";
  if (filter === "cancelled") return status === "Cancelled";
  return true;
}

export function BookingsScreen({ route, navigation }: ScreenProps) {
  const { user } = useAuth();
  const routeStatusFilter = route.params?.statusFilter ?? "all";
  const [statusFilter, setStatusFilter] = useState<AdminRequestStatusFilter>(routeStatusFilter);
  const [pincode, setPincode] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [serviceMenuVisible, setServiceMenuVisible] = useState(false);
  const categories = useRequest<Category[]>("/categories");
  const selectedCategory = categories.data?.find((category) => category._id === categoryId);
  const endpoint = user?.role === "admin"
    ? `/admin/bookings?${new URLSearchParams({ ...(pincode ? { pincode } : {}), ...(categoryId ? { categoryId } : {}) }).toString()}`
    : "/bookings";
  const request = useRequest<Booking[]>(endpoint);
  const visibleRequests = (request.data || []).filter((booking) => matchesStatusFilter(booking.status, statusFilter));
  useFocusEffect(useCallback(() => { void request.reload(true); }, [request.reload]));
  useEffect(() => { setStatusFilter(routeStatusFilter); }, [routeStatusFilter]);
  return (
    <Page>
      <TopHeader eyebrow={user?.role === "admin" ? "Operations" : "Your service activity"} title={user?.role === "admin" ? "Service requests" : "My requests"} detail={user?.role === "admin" ? "Review requests and coordinate a verified provider." : "Track each request from review through completion."} />
      {user?.role === "admin" ? (
        <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
          <Text variant="titleSmall">Filter requests</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TextInput
              mode="outlined"
              label="Pincode"
              value={pincode}
              onChangeText={setPincode}
              keyboardType="number-pad"
              style={{ flex: 1 }}
            />
            <Menu
              visible={serviceMenuVisible}
              onDismiss={() => setServiceMenuVisible(false)}
              anchor={(
                <Button
                  mode="outlined"
                  icon="chevron-down"
                  contentStyle={{ flexDirection: "row-reverse" }}
                  style={{ flex: 1 }}
                  onPress={() => setServiceMenuVisible(true)}
                >
                  {selectedCategory?.name || "All services"}
                </Button>
              )}
            >
              <Menu.Item
                title="All services"
                leadingIcon={categoryId ? undefined : "check"}
                onPress={() => { setCategoryId(""); setServiceMenuVisible(false); }}
              />
              {categories.data?.map((category) => (
                <Menu.Item
                  key={category._id}
                  title={category.name}
                  leadingIcon={categoryId === category._id ? "check" : undefined}
                  onPress={() => { setCategoryId(category._id); setServiceMenuVisible(false); }}
                />
              ))}
              {!categories.loading && !categories.data?.length ? (
                <Menu.Item title={categories.error || "No services available"} disabled />
              ) : null}
            </Menu>
          </View>
          <ErrorBanner message={categories.error} retry={() => void categories.reload(true)} />
        </Card.Content></Card>
      ) : null}
      {user?.role === "admin" && statusFilter !== "all" ? (
        <View style={styles.between}>
          <Text style={styles.mutedSmall}>Showing: {statusFilterLabels[statusFilter]}</Text>
          <Button
            compact
            onPress={() => {
              setStatusFilter("all");
              navigation.setParams({ statusFilter: "all" });
            }}
          >
            Show all
          </Button>
        </View>
      ) : null}
      <ErrorBanner message={request.error} retry={() => void request.reload(true)} />
      {request.loading ? <LoadingState /> : visibleRequests.length
        ? visibleRequests.map((booking) => <BookingCard key={booking.id} booking={booking} admin={user?.role === "admin"} allowCancel={user?.role === "customer"} onChanged={() => void request.reload(true)} />)
        : !request.error ? <EmptyState title="No matching service requests" body={statusFilter === "all" ? "New booking requests will show up here." : `No requests found in ${statusFilterLabels[statusFilter].toLowerCase()}.`} /> : null}
    </Page>
  );
}
