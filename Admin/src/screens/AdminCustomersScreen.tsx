import { Card, Text } from "react-native-paper";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { CustomerSummary } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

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
