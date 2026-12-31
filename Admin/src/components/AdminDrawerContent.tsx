import { DrawerContentComponentProps, DrawerContentScrollView, DrawerItem } from "@react-navigation/drawer";
import { Ionicons } from "@expo/vector-icons";
import { Avatar, Divider, Text, useTheme } from "react-native-paper";
import { View } from "react-native";
import { useAuth } from "../context/AuthContext";

const workspaceItems = [
  { label: "Overview", route: "Overview", icon: "grid-outline" },
  { label: "Service requests", route: "Requests", icon: "receipt-outline" },
  { label: "Profile", route: "Profile", icon: "person-circle-outline" },
] as const;

const adminItems = [
  { label: "Conversations", route: "Messages", icon: "chatbubbles-outline" },
  { label: "Payments", route: "AdminPayments", icon: "card-outline" },
  { label: "Service categories", route: "AdminCategories", icon: "pricetags-outline" },
  { label: "Providers", route: "Providers", icon: "people-outline" },
  { label: "Customers", route: "AdminCustomers", icon: "people-circle-outline" },
  { label: "Notifications", route: "Notifications", icon: "notifications-outline" },
] as const;

export function AdminDrawerContent({ navigation, state, ...props }: DrawerContentComponentProps) {
  const theme = useTheme();
  const { user, signOut } = useAuth();
  const activeRoute = state.routes[state.index]?.name;
  const workspaceState = state.routes.find((route) => route.name === "Workspace")?.state;
  const activeTab = workspaceState?.routes[workspaceState.index ?? 0]?.name;
  const initials = (user?.name || "Admin")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <DrawerContentScrollView
      {...props}
      contentContainerStyle={{ flexGrow: 1, paddingTop: 8 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 16 }}>
        <Avatar.Text size={48} label={initials} style={{ backgroundColor: theme.colors.primaryContainer }} labelStyle={{ color: theme.colors.onPrimaryContainer }} />
        <View style={{ flex: 1 }}>
          <Text variant="titleMedium" numberOfLines={1} style={{ fontWeight: "700" }}>{user?.name || "Admin"}</Text>
          <Text variant="bodySmall" numberOfLines={1} style={{ color: theme.colors.onSurfaceVariant }}>{user?.email}</Text>
        </View>
      </View>
      <Divider style={{ marginHorizontal: 16, marginBottom: 8 }} />
      {workspaceItems.map((item) => (
        <DrawerItem
          key={item.route}
          label={item.label}
          focused={activeRoute === "Workspace" && activeTab === item.route}
          activeTintColor={theme.colors.primary}
          inactiveTintColor={theme.colors.onSurfaceVariant}
          activeBackgroundColor={theme.colors.primaryContainer}
          icon={({ color, size }) => <Ionicons name={item.icon} size={size} color={color} />}
          onPress={() => {
            navigation.navigate("Workspace", { screen: item.route });
            navigation.closeDrawer();
          }}
        />
      ))}
      <Divider style={{ marginHorizontal: 16, marginVertical: 8 }} />
      <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant, marginHorizontal: 16, marginTop: 8, marginBottom: 4, fontWeight: "700" }}>
        Management tools
      </Text>
      {adminItems.map((item) => (
        <DrawerItem
          key={item.route}
          label={item.label}
          focused={activeRoute === item.route}
          activeTintColor={theme.colors.primary}
          inactiveTintColor={theme.colors.onSurfaceVariant}
          activeBackgroundColor={theme.colors.primaryContainer}
          icon={({ color, size }) => <Ionicons name={item.icon} size={size} color={color} />}
          onPress={() => {
            navigation.navigate(item.route);
            navigation.closeDrawer();
          }}
        />
      ))}
      <Divider style={{ marginHorizontal: 16, marginVertical: 8 }} />
      <DrawerItem
        label="Sign out"
        labelStyle={{ color: theme.colors.error }}
        icon={({ size }) => <Ionicons name="log-out-outline" size={size} color={theme.colors.error} />}
        onPress={() => void signOut()}
      />
    </DrawerContentScrollView>
  );
}
