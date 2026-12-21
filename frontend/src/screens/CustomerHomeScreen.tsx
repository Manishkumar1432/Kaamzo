import { useMemo, useState } from "react";
import { ImageBackground, Pressable, ScrollView, View } from "react-native";
import { Button, Card, Text, TextInput, useTheme } from "react-native-paper";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useAuth } from "../context/AuthContext";
import { EmptyState, LoadingState, Page, styles as shared } from "../components/Screen";
import type { Category, Booking } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, BookingCard, styles } from "./shared";

const categoryIcons = ["🔧", "⚡", "🪚", "🎨", "❄️", "🧹", "🛠️", "🚗", "🏠", "🚿", "🔌", "🪠", "🧰", "🧼"];
const legacyCategoryIcons: Record<string, string> = {
  plumbing: "🔧",
  electrical: "⚡",
  carpentry: "🪚",
  painting: "🎨",
  "ac-repair": "❄️",
  cleaning: "🧹",
  "appliance-repair": "🛠️",
  mechanic: "🚗",
  "other-services": "🏠",
};

function categoryIcon(category: Category, index: number): string {
  return legacyCategoryIcons[category.icon]
    || (category.icon && !/^[a-z0-9-]+$/i.test(category.icon) ? category.icon : categoryIcons[index % categoryIcons.length]);
}

export function CustomerHomeScreen() {
  const { user } = useAuth();
  const theme = useTheme();
  const navigation = useNavigation<BottomTabNavigationProp<{ NewRequest: { categoryId?: string } | undefined }>>();
  const categories = useRequest<Category[]>("/categories");
  const bookings = useRequest<Booking[]>("/bookings");
  const [search, setSearch] = useState("");
  const filteredCategories = useMemo(
    () => (categories.data || []).filter((category) => category.name.toLowerCase().includes(search.trim().toLowerCase())),
    [categories.data, search],
  );
  function openMyRequests() {
    navigation.getParent<NavigationProp<{ MyRequests: undefined }>>()?.navigate("MyRequests");
  }
  return (
    <Page>
      <TopHeader eyebrow="Your home, taken care of" title={`Hello, ${user?.name.split(" ")[0] || "there"} 👋`} detail="Book trusted local professionals with admin-coordinated support." />
      <View style={styles.heroShadow}>
        <ImageBackground
          source={require("../../assets/aiomitra-home-banner.png")}
          resizeMode="cover"
          style={styles.heroBanner}
          imageStyle={styles.heroBannerImage}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Book a service now"
            accessibilityHint="Opens the service request form"
            onPress={() => navigation.jumpTo("NewRequest")}
            style={styles.heroBookTarget}
          />
        </ImageBackground>
      </View>
      <Text variant="titleMedium" style={[shared.heading, shared.section]}>Explore services</Text>
      <TextInput mode="outlined" label="Search services" value={search} onChangeText={setSearch} />
      {categories.error ? <ErrorBanner message={categories.error} retry={() => void categories.reload(true)} /> : null}
      {categories.loading ? <LoadingState /> : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20, paddingVertical: 6 }}>
          {filteredCategories.map((category, index) => (
            <Card
              key={category._id}
              style={[styles.categoryCard, { width: 138, minHeight: 72, borderRadius: 16, backgroundColor: theme.colors.surface }]}
              onPress={() => navigation.jumpTo("NewRequest", { categoryId: category._id })}
            >
              <Card.Content style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10 }}>
                <View style={[styles.categoryIconBadge, { width: 38, height: 38, borderRadius: 13, backgroundColor: theme.colors.secondaryContainer }]}>
                  <Text style={[styles.categoryIcon, { fontSize: 19 }]}>{categoryIcon(category, index)}</Text>
                </View>
                <Text variant="labelMedium" numberOfLines={2} style={{ flex: 1, fontWeight: "600" }}>{category.name}</Text>
              </Card.Content>
            </Card>
          ))}
        </ScrollView>
      )}
      <View style={styles.between}>
        <Text variant="titleMedium" style={shared.heading}>Recent requests</Text>
        <Button compact onPress={openMyRequests}>See all</Button>
      </View>
      {bookings.loading ? <LoadingState /> : bookings.data?.length
        ? bookings.data.slice(0, 2).map((booking) => <BookingCard key={booking.id} booking={booking} />)
        : <EmptyState title="Nothing booked yet" body="Your service requests and their updates will appear here." />}
    </Page>
  );
}
