import { View } from "react-native";
import { Button, Card, Text } from "react-native-paper";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { Page } from "../components/Screen";
import { TopHeader, styles } from "./shared";

const tools = [
  { title: "Admin conversations", detail: "Coordinate with customers and providers", route: "Messages" },
  { title: "Payments", detail: "Create quotes and reconcile payment records", route: "AdminPayments" },
  { title: "Service categories", detail: "Add, rename, and activate service types", route: "AdminCategories" },
  { title: "Providers", detail: "Review applications and manage service providers", route: "Providers" },
  { title: "Customers", detail: "View customer account and contact details", route: "AdminCustomers" },
  { title: "Notifications", detail: "Review account and booking updates", route: "Notifications" },
];

export function AdminToolsScreen() {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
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
