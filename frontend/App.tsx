import React from "react";
import { Text } from "react-native";
import { ActivityIndicator, MD3LightTheme, PaperProvider } from "react-native-paper";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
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

function RoleTabs({ role }: { role: UserRole }) {
  const tabs = role === "customer"
    ? [
      { name: "Home", component: CustomerHomeScreen, title: "Home", icon: "⌂" },
      { name: "Requests", component: BookingsScreen, title: "My requests", icon: "▣" },
      { name: "NewRequest", component: RequestScreen, title: "Request", icon: "+" },
      { name: "Messages", component: MessagesScreen, title: "Admin chat", icon: "✉" },
      { name: "Notifications", component: NotificationsScreen, title: "Alerts", icon: "◉" },
      { name: "Profile", component: ProfileScreen, title: "Profile", icon: "◉" },
    ]
    : role === "provider"
      ? [
        { name: "Jobs", component: ProviderJobsScreen, title: "My jobs", icon: "▣" },
        { name: "Messages", component: MessagesScreen, title: "Admin chat", icon: "✉" },
        { name: "Notifications", component: NotificationsScreen, title: "Alerts", icon: "◉" },
        { name: "Profile", component: ProfileScreen, title: "Profile", icon: "◉" },
      ]
      : [
        { name: "Overview", component: AdminOverviewScreen, title: "Overview", icon: "⌂" },
        { name: "Requests", component: BookingsScreen, title: "Bookings", icon: "▣" },
        { name: "Providers", component: ProvidersScreen, title: "Providers", icon: "♙" },
        { name: "Tools", component: AdminToolsScreen, title: "Tools", icon: "⋯" },
        { name: "Profile", component: ProfileScreen, title: "Profile", icon: "◉" },
        { name: "Messages", component: MessagesScreen, title: "Messages", icon: "✉", hidden: true },
        { name: "Notifications", component: NotificationsScreen, title: "Alerts", icon: "◉", hidden: true },
        { name: "AdminPayments", component: PaymentsScreen, title: "Payments", icon: "₹", hidden: true },
        { name: "AdminCategories", component: AdminCategoriesScreen, title: "Categories", icon: "▦", hidden: true },
        { name: "AdminCustomers", component: AdminCustomersScreen, title: "Customers", icon: "♙", hidden: true },
      ];
  return (
    <Tabs.Navigator screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: "#3158D4",
      tabBarInactiveTintColor: "#8792A2",
      tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
      tabBarStyle: { height: 66, paddingTop: 5, paddingBottom: 6, borderTopColor: "#EEF0F5" },
    }}>
      {tabs.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} component={tab.component} options={{
        title: tab.title,
        ...(tab.hidden ? { tabBarButton: () => null } : {}),
        tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 18 }}>{tab.icon}</Text>,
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
