import React from "react";
import { ActivityIndicator, MD3LightTheme, PaperProvider } from "react-native-paper";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth, UserRole } from "./src/context/AuthContext";
import { AuthScreen } from "./src/screens/AuthScreen";
import {
  AdminOverviewScreen,
  AdminCategoriesScreen,
  AdminCustomersScreen,
  AdminToolsScreen,
  BookingsScreen,
  CustomerHomeScreen,
  MessagesScreen,
  NotificationsScreen,
  PaymentsScreen,
  ProfileScreen,
  ProviderHomeScreen,
  ProviderJobsScreen,
  ProvidersScreen,
  RequestScreen,
} from "./src/screens/AppScreens";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const theme = {
  ...MD3LightTheme,
  colors: { ...MD3LightTheme.colors, primary: "#3158D4", secondary: "#20A67A", background: "#F7F8FC", surface: "#FFFFFF" },
};
const tabIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: "home-outline",
  Requests: "receipt-outline",
  NewRequest: "add-circle-outline",
  Messages: "chatbubble-ellipses-outline",
  Notifications: "notifications-outline",
  Profile: "person-circle-outline",
  Jobs: "briefcase-outline",
  Overview: "speedometer-outline",
  Providers: "people-outline",
  Tools: "settings-outline",
  AdminPayments: "card-outline",
  AdminCategories: "pricetags-outline",
  AdminCustomers: "people-outline",
};

function RoleTabs({ role }: { role: UserRole }) {
  const tabs = role === "customer"
    ? [
      { name: "Home", component: CustomerHomeScreen, title: "Home" },
      { name: "Requests", component: BookingsScreen, title: "My requests" },
      { name: "NewRequest", component: RequestScreen, title: "Request" },
      { name: "Messages", component: MessagesScreen, title: "Admin chat" },
      { name: "Notifications", component: NotificationsScreen, title: "Alerts" },
      { name: "Profile", component: ProfileScreen, title: "Profile" },
    ]
    : role === "provider"
      ? [
        { name: "Home", component: ProviderHomeScreen, title: "Home" },
        { name: "Jobs", component: ProviderJobsScreen, title: "My jobs" },
        { name: "Messages", component: MessagesScreen, title: "Admin chat" },
        { name: "Notifications", component: NotificationsScreen, title: "Alerts" },
        { name: "Profile", component: ProfileScreen, title: "Profile" },
      ]
      : [
        { name: "Overview", component: AdminOverviewScreen, title: "Overview" },
        { name: "Requests", component: BookingsScreen, title: "Bookings" },
        { name: "Providers", component: ProvidersScreen, title: "Providers" },
        { name: "Tools", component: AdminToolsScreen, title: "Tools" },
        { name: "Profile", component: ProfileScreen, title: "Profile" },
        { name: "Messages", component: MessagesScreen, title: "Messages", hidden: true },
        { name: "Notifications", component: NotificationsScreen, title: "Alerts", hidden: true },
        { name: "AdminPayments", component: PaymentsScreen, title: "Payments", hidden: true },
        { name: "AdminCategories", component: AdminCategoriesScreen, title: "Categories", hidden: true },
        { name: "AdminCustomers", component: AdminCustomersScreen, title: "Customers", hidden: true },
      ];
  return (
    <Tabs.Navigator screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: "#3158D4",
      tabBarInactiveTintColor: "#8792A2",
      tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
      tabBarStyle: {
        height: 64,
        marginTop: 12,
        marginBottom: 49,
        marginHorizontal: 10,
        paddingTop: 6,
        paddingBottom: 3,
        borderTopWidth: 0,
        borderRadius: 18,
        backgroundColor: "#FFFFFF",
        elevation: 8,
        shadowColor: "#172B4D",
        shadowOpacity: 0.08,
        shadowOffset: { width: 0, height: 4 },
        shadowRadius: 10,
      },
    }}>
      {tabs.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} component={tab.component} options={{
        title: tab.title,
        ...(tab.hidden ? { tabBarButton: () => null } : {}),
        tabBarIcon: ({ color }) => <Ionicons name={tabIcons[tab.name]} size={24} color={color} />,
      }} />)}
    </Tabs.Navigator>
  );
}

function RootNavigation() {
  const { user, loading } = useAuth();
  if (loading) return <ActivityIndicator style={{ flex: 1 }} size="large" />;
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user
          ? <Stack.Screen name="Workspace">{() => <RoleTabs role={user.role} />}</Stack.Screen>
          : <Stack.Screen name="Auth" component={AuthScreen} />}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <PaperProvider theme={theme}>
      <AuthProvider>
        <StatusBar style="dark" />
        <RootNavigation />
      </AuthProvider>
    </PaperProvider>
  );
}
