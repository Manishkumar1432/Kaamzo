import { useCallback, useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, Text, TextInput } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Category, Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, BookingCard, styles } from "./shared";

export function BookingsScreen() {
  const { user } = useAuth();
  const [pincode, setPincode] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const categories = useRequest<Category[]>("/categories");
  const endpoint = user?.role === "admin"
    ? `/admin/bookings?${new URLSearchParams({ ...(pincode ? { pincode } : {}), ...(categoryId ? { categoryId } : {}) }).toString()}`
    : "/bookings";
  const request = useRequest<Booking[]>(endpoint);
  useFocusEffect(useCallback(() => { void request.reload(true); }, [request.reload]));
  return (
    <Page>
      <TopHeader eyebrow={user?.role === "admin" ? "Operations" : "Your service activity"} title={user?.role === "admin" ? "Service requests" : "My requests"} detail={user?.role === "admin" ? "Review requests and coordinate a verified provider." : "Track each request from review through completion."} />
      {user?.role === "admin" ? (
        <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
          <Text variant="titleSmall">Filter requests</Text>
          <TextInput mode="outlined" label="Pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" />
          <View style={styles.categoryGrid}>{(categories.data || []).map((category) => <Chip key={category._id} selected={categoryId === category._id} onPress={() => setCategoryId(categoryId === category._id ? "" : category._id)}>{category.name}</Chip>)}</View>
          <Button mode="outlined" onPress={() => void request.reload(true)}>Apply filters</Button>
        </Card.Content></Card>
      ) : null}
      <ErrorBanner message={request.error} retry={() => void request.reload(true)} />
      {request.loading ? <LoadingState /> : request.data?.length
        ? request.data.map((booking) => <BookingCard key={booking.id} booking={booking} admin={user?.role === "admin"} allowCancel={user?.role === "customer"} onChanged={() => void request.reload(true)} />)
        : <EmptyState title="No service requests" body="New booking requests will show up here." />}
    </Page>
  );
}
