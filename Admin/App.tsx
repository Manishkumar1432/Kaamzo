import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ActivityIndicator, PaperProvider, useTheme } from "react-native-paper";
import { DarkTheme as NavigationDarkTheme, DefaultTheme as NavigationDefaultTheme, getFocusedRouteNameFromRoute, NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createDrawerNavigator } from "@react-navigation/drawer";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { AppRefreshProvider, useAppRefresh } from "./src/context/AppRefreshContext";
import { ThemeModeProvider, useThemeMode } from "./src/context/ThemeModeContext";
import { AdminDrawerContent } from "./src/components/AdminDrawerContent";
import { AdminAuthScreen } from "./src/screens/AdminAuthScreen";
import { AdminCategoriesScreen } from "./src/screens/AdminCategoriesScreen";
import { AdminCustomersScreen } from "./src/screens/AdminCustomersScreen";
import { AdminActivityNavigator } from "./src/screens/AdminActivityScreen";
import { AdminOverviewScreen } from "./src/screens/AdminOverviewScreen";
import { AdminToolsScreen } from "./src/screens/AdminToolsScreen";
import { BookingsScreen } from "./src/screens/BookingsScreen";
import { MessagesScreen } from "./src/screens/MessagesScreen";
import { NotificationsScreen } from "./src/screens/NotificationsScreen";
import { PaymentsScreen } from "./src/screens/PaymentsScreen";
import { ProfileScreen } from "./src/screens/ProfileScreen";
import { ProvidersScreen } from "./src/screens/ProvidersScreen";
import { appTheme, colors, darkTheme } from "./src/theme";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const Drawer = createDrawerNavigator();
const tabIcons: Record<string, keyof typeof Ionicons.glyphMap> = {
  Overview: "grid-outline",
  Requests: "receipt-outline",
  Activity: "time-outline",
  Tools: "construct-outline",
  Profile: "person-circle-outline",
};

function AdminTabs() {
  const theme = useTheme();
  const tabBarStyle = {
    height: 64,
    marginTop: 12,
    marginBottom: 49,
    marginHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 3,
    borderTopWidth: 0,
    borderRadius: 18,
    backgroundColor: theme.colors.surface,
    elevation: 8,
  };
  return (
    <Tabs.Navigator screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: theme.dark ? "#AAB5C5" : "#8792A2",
      tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
      tabBarItemStyle: { flex: 1, borderRadius: 14, marginHorizontal: 2 },
      tabBarStyle,
    }}>
      <Tabs.Screen name="Overview" component={AdminOverviewScreen} options={{ title: "Overview", tabBarIcon: ({ color }) => <Ionicons name={tabIcons.Overview} size={24} color={color} /> }} />
      <Tabs.Screen name="Requests" component={BookingsScreen} options={{ title: "Requests", tabBarIcon: ({ color }) => <Ionicons name={tabIcons.Requests} size={24} color={color} /> }} />
      <Tabs.Screen
        name="Activity"
        component={AdminActivityNavigator}
        options={({ route }) => ({
          title: "Activity",
          tabBarIcon: ({ color }) => <Ionicons name={tabIcons.Activity} size={24} color={color} />,
          tabBarStyle: getFocusedRouteNameFromRoute(route) === "ActivityDetail" ? { display: "none" } : tabBarStyle,
        })}
      />
      <Tabs.Screen name="Tools" component={AdminToolsScreen} options={{ title: "Tools", tabBarIcon: ({ color }) => <Ionicons name={tabIcons.Tools} size={24} color={color} /> }} />
      <Tabs.Screen name="Profile" component={ProfileScreen} options={{ title: "Profile", tabBarIcon: ({ color }) => <Ionicons name={tabIcons.Profile} size={24} color={color} /> }} />
    </Tabs.Navigator>
  );
}

function AdminDrawer() {
  return (
    <Drawer.Navigator
      drawerContent={(props) => <AdminDrawerContent {...props} />}
      screenOptions={{
        headerShown: false,
        drawerType: "front",
        drawerStyle: { width: 300 },
        overlayColor: "rgba(15, 23, 42, 0.45)",
      }}
    >
      <Drawer.Screen name="Workspace" component={AdminTabs} />
      <Drawer.Screen name="Messages" component={MessagesScreen} />
      <Drawer.Screen name="AdminPayments" component={PaymentsScreen} />
      <Drawer.Screen name="AdminCategories" component={AdminCategoriesScreen} />
      <Drawer.Screen name="Providers" component={ProvidersScreen} />
      <Drawer.Screen name="AdminCustomers" component={AdminCustomersScreen} />
      <Drawer.Screen name="Notifications" component={NotificationsScreen} />
    </Drawer.Navigator>
  );
}

function RootNavigation() {
  const { user, loading } = useAuth();
  const { refreshNonce } = useAppRefresh();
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
    <NavigationContainer key={refreshNonce} theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user
          ? <Stack.Screen name="Workspace" component={AdminDrawer} />
          : <Stack.Screen name="Auth" component={AdminAuthScreen} />}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

function AppContent() {
  const { mode, ready } = useThemeMode();
  return (
    <PaperProvider theme={mode === "dark" ? darkTheme : appTheme}>
      <AppRefreshProvider>
        <AuthProvider>
          <StatusBar style={mode === "dark" ? "light" : "dark"} />
          {ready ? <RootNavigation /> : <ActivityIndicator style={{ flex: 1 }} />}
        </AuthProvider>
      </AppRefreshProvider>
    </PaperProvider>
  );
}

export default function App() {
  return <GestureHandlerRootView style={{ flex: 1 }}><ThemeModeProvider><AppContent /></ThemeModeProvider></GestureHandlerRootView>;
}
