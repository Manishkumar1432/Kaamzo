import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Image, RefreshControl, StyleSheet, View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import * as ImagePicker from "expo-image-picker";
import { Button, Card, Chip, Dialog, Divider, Portal, SegmentedButtons, Switch, Text, TextInput } from "react-native-paper";
import { useFocusEffect } from "@react-navigation/native";
import { useNavigation, NavigationProp } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page, styles as shared } from "../components/Screen";

type Category = { _id: string; name: string; icon: string; isActive?: boolean };
type Booking = {
  id: string;
  bookingId: string;
  category: { name: string } | null;
  description: string;
  address: string;
  city: string;
  pincode: string;
  preferredDate: string;
  preferredTime: string;
  imageUrl: string;
  status: string;
  provider?: { name: string; email?: string; phone?: string } | null;
  customer?: { name: string; email?: string; phone?: string } | null;
  customerId?: string;
  providerId?: string | null;
  contactSharingAuthorized?: boolean;
};
type ProviderProfile = { userId: { _id: string; name: string; phone: string; email: string }; verificationStatus: string; availability: string; categoryIds: Array<{ _id: string; name: string }>; completedJobs: number };
type Conversation = { _id: string; bookingId: { bookingId: string }; customerId: string; providerId?: string | null };
type Message = { _id: string; senderId: string; body: string; createdAt: string };
type UserNotification = { _id: string; title: string; body: string; readAt: string | null; createdAt: string };
type PaymentRecord = {
  _id: string;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "refunded" | "failed";
  providerReference: string;
  bookingId: { _id?: string; bookingId?: string; status?: string };
  customerId?: { name?: string; email?: string };
};
type CustomerSummary = { id: string; name: string; email: string; phone: string };

function useRequest<T>(url: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async (refresh = false) => {
    try {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError("");
      const response = await api.get(url);
      setData(response.data as T);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);
  useEffect(() => { void load(); }, [load]);
  return { data, loading, error, refreshing, reload: load };
}

function TopHeader({ eyebrow, title, detail }: { eyebrow: string; title: string; detail?: string }) {
  return (
    <View style={styles.header}>
      <Text variant="labelLarge" style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>
      <Text variant="headlineSmall" style={shared.heading}>{title}</Text>
      {detail ? <Text style={shared.muted}>{detail}</Text> : null}
    </View>
  );
}

function ErrorBanner({ message, retry }: { message: string; retry?: () => void }) {
  if (!message) return null;
  return <Card style={styles.errorCard}><Card.Content style={styles.inline}><Text style={{ color: "#A12E38", flex: 1 }}>{message}</Text>{retry ? <Button compact onPress={retry}>Retry</Button> : null}</Card.Content></Card>;
}

function BookingCard({ booking, admin, allowCancel, onChanged }: { booking: Booking; admin?: boolean; allowCancel?: boolean; onChanged?: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [providerId, setProviderId] = useState("");
  const [status, setStatus] = useState(booking.status);
  const [sharing, setSharing] = useState(Boolean(booking.contactSharingAuthorized));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function cancelBooking() {
    try {
      await api.post(`/bookings/${booking.id}/cancel`);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
  }

  async function loadProviders() {
    try {
      const response = await api.get("/admin/providers?verificationStatus=verified");
      setProviders(response.data as ProviderProfile[]);
    } catch (requestError) { setError(errorMessage(requestError)); }
  }
  async function assign() {
    if (!providerId) return;
    setSaving(true);
    setError("");
    try {
      await api.post(`/admin/bookings/${booking.id}/assign`, { providerId });
      setExpanded(false);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSaving(false); }
  }
  async function updateStatus(nextStatus: string) {
    setSaving(true);
    try {
      await api.patch(`/admin/bookings/${booking.id}/status`, { status: nextStatus });
      setStatus(nextStatus);
      onChanged?.();
    } catch (requestError) { setError(errorMessage(requestError)); }
    finally { setSaving(false); }
  }
  async function updateSharing(value: boolean) {
    setSharing(value);
    try {
      await api.patch(`/admin/bookings/${booking.id}/contact-sharing`, { authorized: value });
      onChanged?.();
    } catch (requestError) { setSharing(!value); setError(errorMessage(requestError)); }
  }

  return (
    <Card style={styles.bookingCard}>
      <Card.Content style={{ gap: 9 }}>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Text variant="labelMedium" style={styles.eyebrow}>{booking.bookingId}</Text>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>{booking.category?.name || "Home service"}</Text>
          </View>
          <Chip compact style={styles.statusChip}>{status}</Chip>
        </View>
        <Text numberOfLines={expanded ? 5 : 2} style={styles.body}>{booking.description}</Text>
        <Text style={styles.mutedSmall}>⌖ {booking.city} · {booking.pincode}</Text>
        <Text style={styles.mutedSmall}>◷ {new Date(booking.preferredDate).toLocaleDateString()} · {booking.preferredTime}</Text>
        {booking.imageUrl ? <Image source={{ uri: booking.imageUrl }} style={styles.bookingImage} /> : null}
        {!admin && booking.provider ? <Text style={styles.body}>Provider: {booking.provider.name}{booking.provider.phone ? ` · ${booking.provider.phone}` : " · contact via admin"}</Text> : null}
        {!admin && booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name}{booking.customer.phone ? ` · ${booking.customer.phone}` : " · contact via admin"}</Text> : null}
        {allowCancel && !["Completed", "Cancelled"].includes(status) ? <Button compact textColor="#B42332" onPress={() => Alert.alert("Cancel request", "Are you sure you want to cancel this service request?", [
          { text: "Keep request", style: "cancel" },
          { text: "Cancel request", style: "destructive", onPress: () => void cancelBooking() },
        ])}>Cancel request</Button> : null}
        {admin && booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name} · {booking.customer.phone} · {booking.customer.email}</Text> : null}
        {admin && booking.provider ? <Text style={styles.body}>Provider: {booking.provider.name} · {booking.provider.phone}</Text> : null}
        {admin ? (
          <>
            <Divider />
            <View style={styles.between}><Text>Allow customer/provider contact sharing</Text><Switch value={sharing} onValueChange={updateSharing} /></View>
            <View style={styles.inline}>
              <Button compact mode="outlined" onPress={() => { setExpanded(!expanded); if (!providers.length) void loadProviders(); }}>Assign provider</Button>
              <Button compact onPress={() => {
                const next = ["Under Review", "Provider Assigned", "Accepted", "In Progress", "Completed", "Cancelled"];
                Alert.alert("Update booking status", "Choose the next status.", [
                  ...next.map((value) => ({ text: value, onPress: () => { void updateStatus(value); } })),
                  { text: "Cancel", style: "cancel" },
                ]);
              }}>Change status</Button>
            </View>
            {expanded ? (
              <View style={{ gap: 8 }}>
                <Text variant="labelLarge">Verified providers for this job</Text>
                {providers.filter((provider) => provider.categoryIds.some((category) => category.name === booking.category?.name)).map((provider) => (
                  <Chip key={provider.userId._id} selected={providerId === provider.userId._id} onPress={() => setProviderId(provider.userId._id)}>
                    {provider.userId.name} · {provider.availability}
                  </Chip>
                ))}
                <Button mode="contained" disabled={!providerId || saving} loading={saving} onPress={assign}>Confirm assignment</Button>
              </View>
            ) : null}
          </>
        ) : null}
        {error ? <Text style={{ color: "#B42332" }}>{error}</Text> : null}
      </Card.Content>
    </Card>
  );
}

export function CustomerHomeScreen() {
  const { user } = useAuth();
  const navigation = useNavigation<BottomTabNavigationProp<{ NewRequest: undefined }>>();
  const categories = useRequest<Category[]>("/categories");
  const bookings = useRequest<Booking[]>("/bookings");
  const [search, setSearch] = useState("");
  const filteredCategories = useMemo(
    () => (categories.data || []).filter((category) => category.name.toLowerCase().includes(search.trim().toLowerCase())),
    [categories.data, search],
  );
  return (
    <Page>
      <TopHeader eyebrow="Your home, taken care of" title={`Hello, ${user?.name.split(" ")[0] || "there"} 👋`} detail="Book trusted local professionals with admin-coordinated support." />
      <Card style={styles.hero}>
        <Card.Content style={{ gap: 8 }}>
          <Text variant="titleLarge" style={{ color: "white", fontWeight: "700" }}>Need a hand at home?</Text>
          <Text style={{ color: "#E5EBFF" }}>Tell us what you need. Our team coordinates the right provider for you.</Text>
          <Button mode="contained" buttonColor="white" textColor="#3158D4" onPress={() => navigation.jumpTo("NewRequest")}>Request a service</Button>
        </Card.Content>
      </Card>
      <Text variant="titleMedium" style={[shared.heading, shared.section]}>Explore services</Text>
      <TextInput mode="outlined" label="Search services" value={search} onChangeText={setSearch} style={{ backgroundColor: "white" }} />
      {categories.error ? <ErrorBanner message={categories.error} retry={() => void categories.reload(true)} /> : null}
      {categories.loading ? <LoadingState /> : (
        <View style={styles.categoryGrid}>
          {filteredCategories.map((category, index) => (
            <Card key={category._id} style={styles.categoryCard}>
              <Card.Content style={{ gap: 4 }}>
                <Text style={styles.categoryIcon}>{["🔧", "⚡", "🪚", "🎨", "❄️", "🧹", "🛠️", "🚗", "🏠"][index % 9]}</Text>
                <Text variant="labelLarge" style={{ color: "#243657" }}>{category.name}</Text>
              </Card.Content>
            </Card>
          ))}
        </View>
      )}
      <View style={styles.between}><Text variant="titleMedium" style={shared.heading}>Recent requests</Text><Text style={styles.linkText}>{bookings.data?.length || 0} total</Text></View>
      {bookings.loading ? <LoadingState /> : bookings.data?.length
        ? bookings.data.slice(0, 2).map((booking) => <BookingCard key={booking.id} booking={booking} />)
        : <EmptyState title="Nothing booked yet" body="Your service requests and their updates will appear here." />}
    </Page>
  );
}

type RequestForm = { categoryId: string; description: string; address: string; city: string; pincode: string; preferredDate: string; preferredTime: string };
export function RequestScreen() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedImage, setSelectedImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { control, handleSubmit, reset } = useForm<RequestForm>({
    defaultValues: { categoryId: "", description: "", address: "", city: "", pincode: "",     preferredDate: new Date().toISOString().slice(0, 10), preferredTime: "Morning" },
  });
  useEffect(() => { api.get("/categories").then((response) => setCategories(response.data)).catch((reason) => setError(errorMessage(reason))); }, []);

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError("Allow photo library access to attach a service photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.75 });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset?.base64) return;
    if ((asset.fileSize || 0) > 5_000_000) {
      setError("Choose an image smaller than 5 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const signatureResponse = await api.post("/uploads/signature");
      const signature = signatureResponse.data as { cloudName: string; apiKey: string; timestamp: number; folder: string; uploadPreset: string; signature: string };
      const body = new FormData();
      body.append("file", `data:${asset.mimeType || "image/jpeg"};base64,${asset.base64}`);
      body.append("api_key", signature.apiKey);
      body.append("timestamp", String(signature.timestamp));
      body.append("folder", signature.folder);
      body.append("upload_preset", signature.uploadPreset);
      body.append("signature", signature.signature);
      const uploaded = await fetch(`https://api.cloudinary.com/v1_1/${signature.cloudName}/image/upload`, { method: "POST", body });
      if (!uploaded.ok) throw new Error("Image upload failed. Try another image.");
      const resultJson = await uploaded.json() as { secure_url: string };
      setSelectedImage(resultJson.secure_url);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }

  async function submit(values: RequestForm) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await api.post("/bookings", { ...values, preferredDate: `${values.preferredDate}T12:00:00`, imageUrl: selectedImage });
      setSuccess(`Request ${response.data.bookingId} has been sent to our team.`);
      reset({ categoryId: "", description: "", address: "", city: "", pincode: "", preferredDate: new Date().toISOString().slice(0, 10), preferredTime: "Morning" });
      setSelectedImage("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }

  const field = (name: keyof RequestForm, label: string, rules: object = {}, multiline = false) => (
    <Controller key={name} control={control} name={name} rules={rules} render={({ field: input, fieldState }) => (
      <TextInput
        label={label} mode="outlined" value={input.value} onChangeText={input.onChange} onBlur={input.onBlur}
        error={Boolean(fieldState.error)} multiline={multiline} numberOfLines={multiline ? 4 : 1}
        keyboardType={name === "pincode" ? "number-pad" : "default"} style={{ backgroundColor: "white" }}
      />
    )} />
  );
  return (
    <Page>
      <TopHeader eyebrow="Tell us what you need" title="Request a service" detail="Your request goes to our admin team, who will coordinate a verified provider." />
      <Card style={styles.formCard}><Card.Content style={{ gap: 14 }}>
        <Controller control={control} name="categoryId" rules={{ required: true }} render={({ field: input }) => (
          <View style={{ gap: 8 }}><Text variant="labelLarge">Service category</Text><View style={styles.categoryGrid}>{categories.map((category) => (
            <Chip key={category._id} selected={input.value === category._id} onPress={() => input.onChange(category._id)}>{category.name}</Chip>
          ))}</View></View>
        )} />
        {field("description", "Describe the issue", { required: true, minLength: 10 }, true)}
        {field("address", "Service address", { required: true, minLength: 5 })}
        <View style={styles.inline}>{field("city", "City", { required: true })}{field("pincode", "Pincode", { required: true, minLength: 3 })}</View>
        {field("preferredDate", "Preferred date (YYYY-MM-DD)", { required: true })}
        <Controller control={control} name="preferredTime" render={({ field: input }) => (
          <View style={{ gap: 8 }}><Text variant="labelLarge">Preferred time</Text><SegmentedButtons value={input.value} onValueChange={input.onChange} buttons={[
            { value: "Morning", label: "Morning" }, { value: "Afternoon", label: "Afternoon" }, { value: "Evening", label: "Evening" },
          ]} /></View>
        )} />
        <Button mode="outlined" icon="image" onPress={pickImage} loading={busy && !success}> {selectedImage ? "Replace attached photo" : "Add an optional photo"} </Button>
        {selectedImage ? <Text style={styles.mutedSmall}>Photo attached</Text> : null}
        {error ? <Text style={{ color: "#B42332" }}>{error}</Text> : null}
        {success ? <Text style={{ color: "#16754C" }}>{success}</Text> : null}
        <Button mode="contained" loading={busy} disabled={busy} onPress={() => { void handleSubmit(submit)(); }} contentStyle={{ height: 48 }}>Send request</Button>
      </Card.Content></Card>
    </Page>
  );
}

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
          <TextInput mode="outlined" label="Pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" style={{ backgroundColor: "white" }} />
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

export function ProviderJobsScreen() {
  const result = useRequest<{ verificationStatus: string; availability: string; jobs: Booking[] }>("/bookings/provider/jobs");
  const [error, setError] = useState("");
  async function update(booking: Booking, status: string) {
    try {
      await api.patch(`/bookings/provider/jobs/${booking.id}/status`, { status });
      await result.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
  }
  if (result.loading) return <LoadingState />;
  const data = result.data;
  return (
    <Page>
      <TopHeader eyebrow="Provider workspace" title="Your jobs" detail={data?.verificationStatus === "verified" ? "Admin-assigned jobs, coordinated through Kaamzo." : "Your provider profile is awaiting admin verification."} />
      <ErrorBanner message={error || result.error} retry={() => void result.reload(true)} />
      {data?.verificationStatus !== "verified" ? <EmptyState title="Verification in progress" body="You will receive job assignments after the admin team verifies your profile." /> : null}
      {data?.jobs?.length ? data.jobs.map((booking) => (
        <Card key={booking.id} style={styles.bookingCard}><Card.Content style={{ gap: 9 }}>
          <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>{booking.category?.name}</Text><Chip compact>{booking.status}</Chip></View>
          <Text style={styles.eyebrow}>{booking.bookingId}</Text><Text>{booking.description}</Text>
          <Text style={styles.mutedSmall}>{booking.address}, {booking.city} · {booking.pincode}</Text>
          {booking.customer ? <Text style={styles.body}>Customer: {booking.customer.name}{booking.customer.phone ? ` · ${booking.customer.phone}` : " · contact admin"}</Text> : <Text style={styles.mutedSmall}>Coordinate with the admin for customer communication.</Text>}
          <Text style={styles.mutedSmall}>{new Date(booking.preferredDate).toLocaleDateString()} · {booking.preferredTime}</Text>
          {booking.status === "Provider Assigned" ? <Button mode="contained" onPress={() => void update(booking, "Accepted")}>Accept job</Button> : null}
          {booking.status === "Accepted" ? <Button mode="contained" onPress={() => void update(booking, "In Progress")}>Start job</Button> : null}
          {booking.status === "In Progress" ? <Button mode="contained" onPress={() => void update(booking, "Completed")}>Mark completed</Button> : null}
        </Card.Content></Card>
      )) : data?.verificationStatus === "verified" ? <EmptyState title="No assigned jobs yet" body="New jobs will appear after the admin team assigns them to you." /> : null}
    </Page>
  );
}

export function AdminOverviewScreen() {
  const overview = useRequest<Record<string, number>>("/admin/overview");
  const items = [
    ["Customers", overview.data?.customers], ["Providers", overview.data?.providers], ["All bookings", overview.data?.totalBookings],
    ["Pending requests", overview.data?.pendingRequests], ["Active jobs", overview.data?.assignedJobs], ["Completed", overview.data?.completedJobs],
    ["Cancelled", overview.data?.cancelledJobs], ["Revenue (INR)", overview.data?.revenue],
  ];
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Operations overview" detail="A live snapshot of service requests and fulfillment." />
      <ErrorBanner message={overview.error} retry={() => void overview.reload(true)} />
      {overview.loading ? <LoadingState /> : <View style={styles.metrics}>{items.map(([label, count]) => (
        <Card key={label} style={styles.metric}><Card.Content><Text variant="headlineSmall" style={styles.metricValue}>{count ?? 0}</Text><Text style={styles.mutedSmall}>{label}</Text></Card.Content></Card>
      ))}</View>}
      <Text style={styles.mutedSmall}>Revenue reflects payment records marked paid. Connect a payment gateway before accepting live payments.</Text>
    </Page>
  );
}

export function ProvidersScreen() {
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("pending");
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get(`/admin/providers${filter === "all" ? "" : `?verificationStatus=${filter}`}`);
      setProviders(response.data as ProviderProfile[]);
      setError("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, [filter]);
  useEffect(() => { void load(); }, [load]);

  async function verify(id: string, status: "verified" | "rejected") {
    try {
      await api.patch(`/admin/providers/${id}/verification`, { status });
      await load();
    } catch (reason) { setError(errorMessage(reason)); }
  }
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Provider verification" detail="Review applications before providers can receive assignments." />
      <SegmentedButtons value={filter} onValueChange={setFilter} buttons={[{ value: "pending", label: "Pending" }, { value: "verified", label: "Verified" }, { value: "all", label: "All" }]} />
      <ErrorBanner message={error} retry={() => void load()} />
      {loading ? <LoadingState /> : providers.length ? providers.map((provider) => (
        <Card key={provider.userId._id} style={styles.bookingCard}><Card.Content style={{ gap: 8 }}>
          <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>{provider.userId.name}</Text><Chip compact>{provider.verificationStatus}</Chip></View>
          <Text style={styles.mutedSmall}>{provider.userId.email} · {provider.userId.phone}</Text>
          <Text>{provider.categoryIds.map((category) => category.name).join(", ")}</Text>
          <Text style={styles.mutedSmall}>Completed jobs: {provider.completedJobs || 0} · {provider.availability}</Text>
          {provider.verificationStatus === "pending" ? <View style={styles.inline}>
            <Button mode="contained" onPress={() => void verify(provider.userId._id, "verified")}>Verify</Button>
            <Button mode="outlined" textColor="#B42332" onPress={() => void verify(provider.userId._id, "rejected")}>Reject</Button>
          </View> : null}
        </Card.Content></Card>
      )) : <EmptyState title="No providers to show" body="Provider applications will appear here." />}
    </Page>
  );
}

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

export function AdminToolsScreen() {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const tools = [
    { title: "Admin conversations", detail: "Coordinate with customers and providers", route: "Messages" },
    { title: "Payments", detail: "Create quotes and reconcile payment records", route: "AdminPayments" },
    { title: "Service categories", detail: "Add, rename, and activate service types", route: "AdminCategories" },
    { title: "Customers", detail: "View customer account and contact details", route: "AdminCustomers" },
    { title: "Notifications", detail: "Review account and booking updates", route: "Notifications" },
  ];
  return (
    <Page>
      <TopHeader eyebrow="Administration" title="Management tools" detail="Service operations, customer coordination, and account settings." />
      {tools.map((tool) => <Card key={tool.route} style={styles.bookingCard} onPress={() => navigation.navigate(tool.route)}>
        <Card.Content style={styles.between}>
          <View style={{ flex: 1 }}><Text variant="titleMedium" style={{ fontWeight: "700" }}>{tool.title}</Text><Text style={styles.mutedSmall}>{tool.detail}</Text></View>
          <Button compact onPress={() => navigation.navigate(tool.route)}>Open</Button>
        </Card.Content>
      </Card>)}
    </Page>
  );
}

export function AdminCustomersScreen() {
  const customers = useRequest<CustomerSummary[]>("/admin/customers");
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Customers" detail="Customer contact information is visible to admins only." />
      <ErrorBanner message={customers.error} retry={() => void customers.reload(true)} />
      {customers.loading ? <LoadingState /> : customers.data?.length ? customers.data.map((customer) => (
        <Card key={customer.id} style={styles.bookingCard}><Card.Content style={{ gap: 5 }}>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>{customer.name}</Text>
          <Text style={styles.mutedSmall}>{customer.email}</Text>
          <Text style={styles.mutedSmall}>{customer.phone}</Text>
        </Card.Content></Card>
      )) : <EmptyState title="No customer accounts" body="Registered customers will appear here." />}
    </Page>
  );
}

export function PaymentsScreen() {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const payments = useRequest<PaymentRecord[]>(admin ? "/admin/payments" : "/payments");
  const bookings = useRequest<Booking[]>(admin ? "/admin/bookings" : "/bookings");
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paidBookingIds = new Set((payments.data || []).map((payment) => payment.bookingId?._id).filter(Boolean));
  const eligibleBookings = (bookings.data || []).filter((booking) => booking.status !== "Cancelled" && !paidBookingIds.has(booking.id));

  async function createPayment() {
    if (!selectedBooking || !Number(amount)) return;
    setBusy(true);
    setError("");
    try {
      await api.post(`/admin/bookings/${selectedBooking.id}/payment`, { amount: Number(amount) });
      setSelectedBooking(null);
      setAmount("");
      await payments.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function updatePayment(payment: PaymentRecord, status: PaymentRecord["status"]) {
    try {
      await api.patch(`/admin/payments/${payment._id}`, { status });
      await payments.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
  }

  return (
    <Page>
      <TopHeader eyebrow={admin ? "Admin workspace" : "Your account"} title="Payments" detail={admin ? "Create service quotes and reconcile records. Payment collection is not connected to a gateway." : "Review payment requests and their latest status."} />
      <ErrorBanner message={error || payments.error} retry={() => void payments.reload(true)} />
      {admin ? (
        <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
          <Text variant="titleMedium" style={{ fontWeight: "700" }}>Create a payment quote</Text>
          {eligibleBookings.length ? eligibleBookings.map((booking) => <Button key={booking.id} mode={selectedBooking?.id === booking.id ? "contained-tonal" : "outlined"} compact onPress={() => setSelectedBooking(booking)}>
            {booking.bookingId} · {booking.category?.name}
          </Button>) : <Text style={styles.mutedSmall}>No bookings are available for a new quote.</Text>}
          {selectedBooking ? <>
            <TextInput mode="outlined" label="Amount (INR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" style={{ backgroundColor: "white" }} />
            <Button mode="contained" loading={busy} disabled={busy || Number(amount) <= 0} onPress={() => void createPayment()}>Create payment request</Button>
          </> : null}
        </Card.Content></Card>
      ) : null}
      {payments.loading ? <LoadingState /> : payments.data?.length ? payments.data.map((payment) => (
        <Card key={payment._id} style={styles.bookingCard}><Card.Content style={{ gap: 8 }}>
          <View style={styles.between}><Text variant="titleMedium" style={{ fontWeight: "700" }}>INR {payment.amount.toFixed(2)}</Text><Chip compact>{payment.status}</Chip></View>
          <Text style={styles.mutedSmall}>Booking {payment.bookingId?.bookingId || "—"} · {payment.bookingId?.status || ""}</Text>
          {admin && payment.customerId ? <Text style={styles.mutedSmall}>Customer: {payment.customerId.name} · {payment.customerId.email}</Text> : null}
          {admin && payment.status === "pending" ? <Button compact mode="outlined" onPress={() => Alert.alert("Reconcile payment", "Only mark this as paid after confirming the payment outside Kaamzo.", [
            { text: "Cancel", style: "cancel" },
            { text: "Confirmed paid", onPress: () => void updatePayment(payment, "paid") },
          ])}>Mark paid (manual confirmation)</Button> : null}
          {admin && payment.status === "paid" ? <Button compact onPress={() => void updatePayment(payment, "refunded")}>Mark refunded</Button> : null}
        </Card.Content></Card>
      )) : !payments.loading ? <EmptyState title="No payment records" body={admin ? "Create a quote after confirming the service price with the customer." : "Payment requests from the service team will appear here."} /> : null}
    </Page>
  );
}

export function AdminCategoriesScreen() {
  const categories = useRequest<Category[]>("/admin/categories");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function createCategory() {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/admin/categories", {
        name: trimmed,
        slug: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        description: description.trim(),
      });
      setName("");
      setDescription("");
      await categories.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function toggleCategory(category: Category & { isActive?: boolean }) {
    try {
      await api.patch(`/admin/categories/${category._id}`, { isActive: category.isActive === false });
      await categories.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
  }
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Service categories" detail="Manage the active services available to customers and providers." />
      <ErrorBanner message={error || categories.error} retry={() => void categories.reload(true)} />
      <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Add a category</Text>
        <TextInput mode="outlined" label="Category name" value={name} onChangeText={setName} style={{ backgroundColor: "white" }} />
        <TextInput mode="outlined" label="Short description (optional)" value={description} onChangeText={setDescription} style={{ backgroundColor: "white" }} />
        <Button mode="contained" loading={busy} disabled={busy || name.trim().length < 2} onPress={() => void createCategory()}>Add service</Button>
      </Card.Content></Card>
      {categories.loading ? <LoadingState /> : (categories.data || []).map((category) => (
        <Card key={category._id} style={styles.bookingCard}><Card.Content style={styles.between}>
          <View><Text variant="titleMedium" style={{ fontWeight: "700" }}>{category.name}</Text><Text style={styles.mutedSmall}>{category.isActive === false ? "Inactive" : "Active"}</Text></View>
          <Button compact onPress={() => void toggleCategory(category)}>{category.isActive === false ? "Activate" : "Deactivate"}</Button>
        </Card.Content></Card>
      ))}
    </Page>
  );
}

export function MessagesScreen() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get("/messages/conversations");
      setConversations(response.data as Conversation[]);
      if (user?.role === "admin") {
        const requestResponse = await api.get("/admin/bookings");
        setBookings(requestResponse.data as Booking[]);
      }
      setError("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setLoading(false); }
  }, [user?.role]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => {
    if (!selected) return;
    api.get(`/messages/conversations/${selected._id}`).then((response) => setMessages(response.data as Message[])).catch((reason) => setError(errorMessage(reason)));
  }, [selected]);

  async function startConversation(booking: Booking, participantRole: "customer" | "provider") {
    const participantId = participantRole === "customer" ? booking.customerId : booking.providerId;
    if (!participantId) return;
    try {
      const response = await api.post("/messages/conversations", { bookingId: booking.id, participantId, participantRole });
      setSelected(response.data as Conversation);
      await load();
    } catch (reason) { setError(errorMessage(reason)); }
  }
  async function send() {
    if (!selected || !body.trim()) return;
    setSending(true);
    try {
      const response = await api.post(`/messages/conversations/${selected._id}`, { body: body.trim() });
      setMessages((previous) => [...previous, response.data as Message]);
      setBody("");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setSending(false); }
  }

  return (
    <Page>
      <TopHeader eyebrow="Coordinated communication" title={user?.role === "admin" ? "Conversations" : "Talk to our team"} detail="Customer and provider conversations are kept separate and coordinated by the admin." />
      <ErrorBanner message={error} retry={() => void load()} />
      {selected ? (
        <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
          <View style={styles.between}><Text variant="titleMedium">Request {selected.bookingId?.bookingId}</Text><Button compact onPress={() => setSelected(null)}>Back</Button></View>
          <Divider />
          {messages.map((message) => <View key={message._id} style={[styles.messageBubble, message.senderId === user?.id ? styles.ownMessage : null]}>
            <Text>{message.body}</Text><Text style={styles.mutedSmall}>{new Date(message.createdAt).toLocaleString()}</Text>
          </View>)}
          <TextInput mode="outlined" label="Message the admin team" value={body} onChangeText={setBody} multiline style={{ backgroundColor: "white" }} />
          <Button mode="contained" loading={sending} disabled={!body.trim()} onPress={send}>Send message</Button>
        </Card.Content></Card>
      ) : (
        <>
          {loading ? <LoadingState /> : conversations.map((conversation) => (
            <Card key={conversation._id} style={styles.bookingCard} onPress={() => setSelected(conversation)}>
              <Card.Content style={styles.between}><View><Text variant="titleMedium">Request {conversation.bookingId?.bookingId}</Text><Text style={styles.mutedSmall}>Admin-coordinated conversation</Text></View><Button onPress={() => setSelected(conversation)}>Open</Button></Card.Content>
            </Card>
          ))}
          {user?.role === "admin" ? (
            <>
              <Text variant="titleMedium" style={shared.heading}>Start a conversation</Text>
              {bookings.filter((booking) => booking.status !== "Cancelled").map((booking) => (
                <Card key={booking.id} style={styles.bookingCard}><Card.Content style={{ gap: 6 }}>
                  <Text variant="titleMedium">{booking.bookingId} · {booking.category?.name}</Text>
                  <View style={styles.inline}>
                    <Button compact onPress={() => void startConversation(booking, "customer")}>Message customer</Button>
                    {booking.providerId ? <Button compact onPress={() => void startConversation(booking, "provider")}>Message provider</Button> : null}
                  </View>
                </Card.Content></Card>
              ))}
            </>
          ) : !conversations.length ? <EmptyState title="No conversations yet" body="Send a booking request and the admin team will coordinate with you here." /> : null}
        </>
      )}
    </Page>
  );
}

export function ProfileScreen() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useFocusEffect(useCallback(() => {
    api.get("/auth/me").then((response) => setProfile(response.data.profile)).catch((reason) => setError(errorMessage(reason)));
  }, []));
  async function updateProfile(values: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await api.patch("/auth/profile", values);
      const response = await api.get("/auth/me");
      setProfile(response.data.profile);
      Alert.alert("Profile saved", "Your profile details have been updated.");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  const profileAddress = typeof profile?.address === "string" ? profile.address : "";
  const profileCity = typeof profile?.city === "string" ? profile.city : "";
  const profilePincode = typeof profile?.pincode === "string" ? profile.pincode : "";
  const profileSkills = Array.isArray(profile?.skills) ? (profile.skills as string[]).join(", ") : "";
  const profileExperience = typeof profile?.experienceYears === "number" ? String(profile.experienceYears) : "0";
  const isAvailable = profile?.availability !== "unavailable";
  return (
    <Page>
      <TopHeader eyebrow={`${user?.role || ""} account`} title="Your profile" detail="Keep your account and service details up to date." />
      <Card style={styles.formCard}><Card.Content style={{ gap: 12 }}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>{user?.name}</Text>
        <Text style={styles.mutedSmall}>{user?.email}</Text><Text style={styles.mutedSmall}>{user?.phone}</Text>
        {user?.role !== "admin" ? <ProfileEditor key={JSON.stringify(profile)} address={profileAddress} city={profileCity} pincode={profilePincode} provider={user?.role === "provider"} skills={profileSkills} experience={profileExperience} available={isAvailable} busy={busy} onSave={updateProfile} /> : null}
        {user?.role === "provider" ? <Text style={styles.mutedSmall}>Verification: {String(profile?.verificationStatus || "pending")} · Availability: {String(profile?.availability || "available")}</Text> : null}
        {error ? <Text style={{ color: "#B42332" }}>{error}</Text> : null}
        <Button mode="outlined" onPress={() => Alert.alert("Sign out", "Do you want to sign out of Kaamzo?", [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => void signOut() }])}>Sign out</Button>
      </Card.Content></Card>
    </Page>
  );
}

function ProfileEditor({ address, city, pincode, provider, skills, experience, available, busy, onSave }: {
  address: string; city: string; pincode: string; provider: boolean; skills: string; experience: string; available: boolean; busy: boolean; onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [addressValue, setAddressValue] = useState(address);
  const [cityValue, setCityValue] = useState(city);
  const [pincodeValue, setPincodeValue] = useState(pincode);
  const [skillsValue, setSkillsValue] = useState(skills);
  const [experienceValue, setExperienceValue] = useState(experience);
  const [availableValue, setAvailableValue] = useState(available);
  return (
    <View style={{ gap: 10 }}>
      <TextInput mode="outlined" label="Address" value={addressValue} onChangeText={setAddressValue} style={{ backgroundColor: "white" }} />
      {!provider ? <TextInput mode="outlined" label="City" value={cityValue} onChangeText={setCityValue} style={{ backgroundColor: "white" }} /> : null}
      <TextInput mode="outlined" label="Pincode" value={pincodeValue} onChangeText={setPincodeValue} style={{ backgroundColor: "white" }} />
      {provider ? <>
        <TextInput mode="outlined" label="Skills (comma separated)" value={skillsValue} onChangeText={setSkillsValue} style={{ backgroundColor: "white" }} />
        <TextInput mode="outlined" label="Years of experience" value={experienceValue} onChangeText={setExperienceValue} keyboardType="number-pad" style={{ backgroundColor: "white" }} />
        <View style={styles.between}><Text>Available for assignments</Text><Switch value={availableValue} onValueChange={setAvailableValue} /></View>
      </> : null}
      <Button mode="contained" loading={busy} onPress={() => void onSave({
        address: addressValue,
        ...(provider ? {
          skills: skillsValue.split(",").map((skill) => skill.trim()).filter(Boolean),
          experienceYears: Number(experienceValue),
          availability: availableValue ? "available" : "unavailable",
        } : { city: cityValue }),
        pincode: pincodeValue,
      })}>Save profile</Button>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 4, paddingTop: 4, paddingBottom: 8 },
  eyebrow: { color: "#3158D4", fontWeight: "700", letterSpacing: 0.8 },
  hero: { borderRadius: 20, backgroundColor: "#3158D4", padding: 5 },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  categoryCard: { width: "31.5%", borderRadius: 16, backgroundColor: "white", minHeight: 92 },
  categoryIcon: { fontSize: 24 },
  bookingCard: { borderRadius: 18, backgroundColor: "white" },
  formCard: { borderRadius: 20, backgroundColor: "white" },
  statusChip: { backgroundColor: "#EEF2FF" },
  body: { color: "#344054", lineHeight: 20 },
  mutedSmall: { color: "#667085", fontSize: 12 },
  linkText: { color: "#3158D4", fontWeight: "600" },
  inline: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  errorCard: { borderRadius: 14, backgroundColor: "#FFF0F0" },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { width: "48%", borderRadius: 16, backgroundColor: "white" },
  metricValue: { color: "#3158D4", fontWeight: "800" },
  bookingImage: { width: "100%", height: 160, borderRadius: 14 },
  messageBubble: { alignSelf: "flex-start", maxWidth: "90%", backgroundColor: "#F1F4FA", borderRadius: 14, padding: 12, gap: 5 },
  ownMessage: { alignSelf: "flex-end", backgroundColor: "#E7ECFF" },
  unreadCard: { borderWidth: 1, borderColor: "#B7C7FF" },
});
