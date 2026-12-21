import React from "react";
import { ActivityIndicator, PaperProvider, useTheme } from "react-native-paper";
import { DarkTheme as NavigationDarkTheme, DefaultTheme as NavigationDefaultTheme, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthProvider, useAuth, UserRole } from "./src/context/AuthContext";
import { ThemeModeProvider, useThemeMode } from "./src/context/ThemeModeContext";
import { AuthScreen } from "./src/screens/AuthScreen";
import { appTheme, colors, darkTheme } from "./src/theme";
import { BookingsScreen } from "./src/screens/BookingsScreen";
import { CustomerHomeScreen } from "./src/screens/CustomerHomeScreen";
import { MessagesScreen } from "./src/screens/MessagesScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { PaymentQrScreen } from "./src/screens/PaymentQrScreen";
import { PersonalDetailsScreen } from "./src/screens/PersonalDetailsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ProviderHomeScreen } from "./src/screens/ProviderHomeScreen";
import { ProviderJobsScreen } from "./src/screens/ProviderJobsScreen";
import { RequestScreen } from "./src/screens/RequestScreen";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const tabIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: "home-outline",
  Requests: "receipt-outline",
  NewRequest: "add-circle-outline",
  Messages: "chatbubble-ellipses-outline",
  Notifications: "notifications-outline",
  Profile: "person-circle-outline",
  Jobs: "briefcase-outline",
};

function RoleTabs({ role }: { role: UserRole }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tabs = role === "customer"
    ? [
      { name: "Home", component: CustomerHomeScreen, title: "Home" },
      { name: "Requests", component: BookingsScreen, title: "My requests" },
      { name: "NewRequest", component: RequestScreen, title: "Request" },
      { name: "Notifications", component: NotificationsScreen, title: "Alerts" },
      { name: "Profile", component: ProfileScreen, title: "Profile" },
    ]
    : [
        { name: "Home", component: ProviderHomeScreen, title: "Home" },
        { name: "Jobs", component: ProviderJobsScreen, title: "My jobs" },
        { name: "Messages", component: MessagesScreen, title: "Admin chat" },
        { name: "Notifications", component: NotificationsScreen, title: "Alerts" },
        { name: "Profile", component: ProfileScreen, title: "Profile" },
      ];
  return (
    <Tabs.Navigator screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: theme.dark ? "#AAB5C5" : "#8792A2",
      tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
      tabBarItemStyle: { borderRadius: 14, marginHorizontal: 2 },
      tabBarStyle: {
        height: 64 + insets.bottom,
        marginTop: 12,
        marginBottom: 0,
        marginHorizontal: 10,
        paddingTop: 6,
        paddingBottom: Math.max(insets.bottom, 3),
        borderTopWidth: 0,
        borderRadius: 18,
        backgroundColor: theme.colors.surface,
        elevation: 8,
        shadowColor: theme.dark ? "#000000" : "#172B4D",
        shadowOpacity: 0.08,
        shadowOffset: { width: 0, height: 4 },
        shadowRadius: 10,
      },
    }}>
      {tabs.map((tab) => <Tabs.Screen key={tab.name} name={tab.name} component={tab.component} options={{
        title: tab.title,
        tabBarIcon: ({ color }) => <Ionicons name={tabIcons[tab.name]} size={24} color={color} />,
      }} />)}
    </Tabs.Navigator>
  );
}

function RootNavigation() {
  const { user, loading } = useAuth();
  const paperTheme = useTheme();
  if (loading) return <ActivityIndicator style={{ flex: 1 }} size="large" />;
  const baseNavigationTheme = paperTheme.dark ? NavigationDarkTheme : NavigationDefaultTheme;
  const navigationTheme = {
    ...baseNavigationTheme,
    colors: {
      ...baseNavigationTheme.colors,
      primary: paperTheme.colors.primary,
      background: paperTheme.colors.background,
      card: paperTheme.colors.surface,
      text: paperTheme.colors.onSurface,
      border: paperTheme.colors.outline,
      notification: paperTheme.colors.secondary,
    },
  };
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user
          ? <>
            <Stack.Screen name="Workspace">{() => <RoleTabs role={user.role} />}</Stack.Screen>
            <Stack.Screen name="PersonalDetails" component={PersonalDetailsScreen} />
            {user.role === "customer" ? <Stack.Screen name="PaymentQr" component={PaymentQrScreen} /> : null}
            {user.role === "customer" ? <Stack.Screen name="MyRequests" component={BookingsScreen} /> : null}
          </>
          : <Stack.Screen name="Auth" component={AuthScreen} />}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function AppContent() {
  const { mode, ready } = useThemeMode();
  return (
    <PaperProvider theme={mode === "dark" ? darkTheme : appTheme}>
      <AuthProvider>
        <StatusBar style={mode === "dark" ? "light" : "dark"} />
        {ready ? <RootNavigation /> : <ActivityIndicator style={{ flex: 1 }} />}
      </AuthProvider>
    </PaperProvider>
  );
}

export default function App() {
  return <SafeAreaProvider><ThemeModeProvider><AppContent /></ThemeModeProvider></SafeAreaProvider>;
}
