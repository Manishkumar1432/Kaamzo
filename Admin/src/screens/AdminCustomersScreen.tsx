import { useState } from "react";
import { Button, Card, Text } from "react-native-paper";
import { AdminAccountForm } from "../components/AdminAccountForm";
import { EmptyState, LoadingState, Page } from "../components/Screen";
import type { CustomerSummary } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

export function AdminCustomersScreen() {
  const customers = useRequest<CustomerSummary[]>("/admin/customers");
  const [addingCustomer, setAddingCustomer] = useState(false);
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Customers" detail="Customer contact information is visible to admins only." />
      <Button mode="outlined" icon={addingCustomer ? "close" : "account-plus-outline"} onPress={() => setAddingCustomer((adding) => !adding)}>
        {addingCustomer ? "Cancel" : "Add customer"}
      </Button>
      {addingCustomer ? <AdminAccountForm role="customer" onCreated={() => void customers.reload(true)} /> : null}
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
