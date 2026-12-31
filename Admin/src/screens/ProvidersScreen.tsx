import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Card, Chip, SegmentedButtons, Text } from "react-native-paper";
import { AdminAccountForm } from "../components/AdminAccountForm";
import api, { errorMessage } from "../services/api";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { ProviderProfile } from "./screenTypes";
import { TopHeader, ErrorBanner, styles } from "./shared";

export function ProvidersScreen() {
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("pending");
  const [addingProvider, setAddingProvider] = useState(false);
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
      <Button mode="outlined" icon={addingProvider ? "close" : "account-plus-outline"} onPress={() => setAddingProvider((adding) => !adding)}>
        {addingProvider ? "Cancel" : "Add service provider"}
      </Button>
      {addingProvider ? <AdminAccountForm role="provider" onCreated={() => void load()} /> : null}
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
