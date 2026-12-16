import { useCallback } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, BookingCard, styles } from "./shared";

export function BookingsScreen() {
  const request = useRequest<Booking[]>("/bookings");
  useFocusEffect(useCallback(() => { void request.reload(true); }, [request.reload]));
  return (
    <Page>
      <TopHeader eyebrow="Your service activity" title="My requests" detail="Track each request from review through completion." />
      <ErrorBanner message={request.error} retry={() => void request.reload(true)} />
      {request.loading ? <LoadingState /> : request.data?.length
        ? request.data.map((booking) => <BookingCard key={booking.id} booking={booking} allowCancel onChanged={() => void request.reload(true)} />)
        : <EmptyState title="No service requests" body="New booking requests will show up here." />}
    </Page>
  );
}
