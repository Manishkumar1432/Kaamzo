import { useCallback, useState } from "react";
import { Alert, Linking, View } from "react-native";
import { Avatar, Button, Card, Chip, Divider, List, ProgressBar, Switch, Text, useTheme } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import { NavigationProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeModeContext";
import api, { errorMessage } from "../services/api";
import { LoadingState, Page, styles as shared } from "../components/Screen";
import { colors } from "../theme";
import { TopHeader, ErrorBanner, styles } from "./shared";

export function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { mode, ready: themeReady, toggleMode } = useThemeMode();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [error, setError] = useState("");
  const [appearanceError, setAppearanceError] = useState("");
  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      const response = await api.get("/auth/me");
      setProfile(response.data.profile);
      setError("");
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoadingProfile(false);
    }
  }, []);
  useFocusEffect(useCallback(() => {
    void loadProfile();
  }, [loadProfile]));
  async function toggleAppearance() {
    setAppearanceError("");
    try {
      await toggleMode();
    } catch (reason) {
      console.error("Could not save appearance preference", reason);
      setAppearanceError("Could not save appearance preference. Please try again.");
    }
  }
  async function openContactLink(url: string) {
    try {
      await Linking.openURL(url);
    } catch (reason) {
      console.error("Could not open contact link", reason);
      Alert.alert("Could not open link", "Please check that a compatible app is installed and try again.");
    }
  }
  const roleLabel = user?.role === "provider" ? "Service provider" : "Customer";
  const initials = (user?.name || "Kaamzo").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const profileAddress = typeof profile?.address === "string" ? profile.address : "";
  const profileCity = typeof profile?.city === "string" ? profile.city : "";
  const profilePincode = typeof profile?.pincode === "string" ? profile.pincode : "";
  const profileSkills = Array.isArray(profile?.skills) ? (profile.skills as string[]).join(", ") : "";
  const isAvailable = profile?.availability !== "unavailable";
  const provider = user?.role === "provider";
  const customer = user?.role === "customer";
  const completionItems = [
    Boolean(user?.name),
    Boolean(user?.email),
    Boolean(user?.phone),
    Boolean(profileAddress),
    Boolean(profilePincode),
    !customer || Boolean(profileCity),
    !provider || Boolean(profileSkills),
    !provider || profile?.experienceYears !== undefined,
    !provider || (Array.isArray(profile?.categoryIds) && profile.categoryIds.length > 0),
    !provider || Boolean(profile?.bankName),
    !provider || Boolean(profile?.accountHolderName),
    !provider || Boolean(profile?.bankAccountNumber),
    !provider || Boolean(profile?.ifscCode),
    !provider || Boolean(profile?.paymentMobileNumber),
  ];
  const completion = Math.round((completionItems.filter(Boolean).length / completionItems.length) * 100);
  const quickActions: Array<{ title: string; route: string; icon: keyof typeof Ionicons.glyphMap }> = user?.role === "provider"
    ? [
      { title: "My jobs", route: "Jobs", icon: "briefcase-outline" },
      { title: "Talk to admin", route: "Messages", icon: "chatbubble-ellipses-outline" },
      { title: "Alerts", route: "Notifications", icon: "notifications-outline" },
    ]
    : [
      { title: "My requests", route: "Requests", icon: "receipt-outline" },
      { title: "Alerts", route: "Notifications", icon: "notifications-outline" },
    ];
  return (
    <Page>
      <TopHeader eyebrow="Account" title="Your profile" detail="Manage your personal details and account preferences." />
      <Card style={styles.profileHero}>
        <Card.Content style={styles.profileHeroContent}>
          <Avatar.Text size={70} label={initials} style={styles.profileAvatar} labelStyle={styles.profileAvatarLabel} />
          <View style={{ flex: 1, gap: 5 }}>
            <Text variant="titleLarge" style={styles.profileHeroName}>{user?.name}</Text>
            <Text style={styles.profileHeroEmail}>{user?.email}</Text>
            <Chip compact style={styles.profileRoleChip} textStyle={styles.profileRoleText}>{roleLabel}</Chip>
          </View>
        </Card.Content>
      </Card>
      {provider ? (
        <Card style={styles.profileStatusCard}>
          <Card.Content style={{ gap: 10 }}>
            <Text variant="titleSmall" style={{ fontWeight: "700" }}>Provider status</Text>
            <View style={styles.inline}>
              <Chip compact icon="shield-check" style={profile?.verificationStatus === "verified" ? styles.verifiedChip : styles.pendingChip} textStyle={{ color: profile?.verificationStatus === "verified" ? "#155E36" : "#6B4E00" }}>
                {String(profile?.verificationStatus || "pending")}
              </Chip>
              <Chip compact icon={isAvailable ? "check-circle" : "pause-circle"}>
                {isAvailable ? "Available for jobs" : "Unavailable"}
              </Chip>
            </View>
          </Card.Content>
        </Card>
      ) : null}
      <Card style={styles.formCard}>
        <Card.Content style={{ gap: 10 }}>
          <View style={styles.between}>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>Profile strength</Text>
            <Text style={styles.linkText}>{completion}%</Text>
          </View>
          <ProgressBar progress={completion / 100} color={colors.accent} style={[styles.profileProgress, { backgroundColor: theme.colors.surfaceVariant }]} />
          <Text style={styles.mutedSmall}>{completion === 100 ? "Your profile is complete." : "Complete your details to help us serve you better."}</Text>
        </Card.Content>
      </Card>
      {error ? <ErrorBanner message={error} retry={() => void loadProfile()} /> : null}
      {loadingProfile ? <LoadingState /> : (
        <Card style={styles.formCard} onPress={() => navigation.navigate("PersonalDetails")}>
          <Card.Content style={styles.profileQuickContent}>
            <Ionicons name="person-outline" size={22} color={colors.primary} />
            <View style={{ flex: 1, gap: 3 }}>
              <Text variant="labelLarge">Personal details</Text>
              <Text style={styles.mutedSmall}>Edit your name, contact, and account details</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#98A2B3" />
          </Card.Content>
        </Card>
      )}
      {quickActions.length ? (
        <View style={{ gap: 8 }}>
          <Text variant="titleMedium" style={shared.heading}>Quick access</Text>
          <Card style={styles.formCard}>
            <Card.Content style={{ paddingVertical: 0 }}>
              {quickActions.map((action, index) => (
                <View key={action.route}>
                  <ContactAction
                    title={action.title}
                    icon={action.icon}
                    onPress={() => navigation.navigate(action.route)}
                  />
                  {index < quickActions.length - 1 ? <Divider /> : null}
                </View>
              ))}
            </Card.Content>
          </Card>
        </View>
      ) : null}
      <Card style={styles.profileStatusCard}>
        <Card.Content style={styles.appearanceContent}>
          <View style={styles.appearanceIcon}>
            <Ionicons name={mode === "dark" ? "moon" : "sunny"} size={20} color={colors.accent} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="titleSmall" style={{ fontWeight: "700" }}>Appearance</Text>
            <Text style={styles.mutedSmall}>{mode === "dark" ? "Dark mode is on" : "Light mode is on"}</Text>
          </View>
          <Switch value={mode === "dark"} disabled={!themeReady} onValueChange={() => void toggleAppearance()} />
        </Card.Content>
      </Card>
      {appearanceError ? <Text style={{ color: theme.colors.error }}>{appearanceError}</Text> : null}
      <View style={{ gap: 8 }}>
        <Text variant="titleMedium" style={shared.heading}>About & Support</Text>
        <Card style={styles.formCard}>
          <Card.Content style={{ gap: 8 }}>
            <Text variant="titleSmall" style={{ fontWeight: "700" }}>About Us</Text>
            <Text style={styles.body}>Kaamzo connects customers with home-service providers. Customers can request services and track bookings, while providers manage their assigned jobs.</Text>
            <Divider />
            <Text variant="titleSmall" style={{ fontWeight: "700" }}>Help & Contact</Text>
            <View>
              <ContactAction
                title="Email us"
                detail="manishkumardphs9090@gmail.com"
                icon="mail-outline"
                onPress={() => void openContactLink("mailto:manishkumardphs9090@gmail.com")}
              />
              <Divider />
              <ContactAction
                title="Call us"
                detail="9304248307"
                icon="call-outline"
                onPress={() => void openContactLink("tel:9304248307")}
              />
              <Divider />
              <ContactAction
                title="WhatsApp"
                detail="7979711320"
                icon="logo-whatsapp"
                onPress={() => void openContactLink("https://wa.me/917979711320")}
              />
              <Divider />
              <ContactAction
                title="Instagram"
                detail="@manishflipper143"
                icon="logo-instagram"
                onPress={() => void openContactLink("https://www.instagram.com/manishflipper143?knvt=MTQwaXVyYXpndnlmcg==")}
              />
            </View>
          </Card.Content>
        </Card>
      </View>
      <Card style={styles.profileSignOutCard}>
        <Card.Content style={styles.between}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text variant="titleSmall" style={{ fontWeight: "700" }}>Sign out</Text>
            <Text style={styles.mutedSmall}>You can sign back in anytime.</Text>
          </View>
          <Button mode="outlined" textColor={theme.colors.error} onPress={() => Alert.alert("Sign out", "Do you want to sign out of Kaamzo?", [
            { text: "Cancel", style: "cancel" },
            { text: "Sign out", style: "destructive", onPress: () => void signOut() },
          ])}>Sign out</Button>
        </Card.Content>
      </Card>
    </Page>
  );
}

function ContactAction({ title, detail, icon, onPress }: {
  title: string;
  detail?: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <List.Item
      title={title}
      description={detail}
      onPress={onPress}
      style={{ paddingHorizontal: 0 }}
      left={() => <Ionicons name={icon} size={22} color={colors.primary} style={{ marginHorizontal: 12, alignSelf: "center" }} />}
      right={() => <Ionicons name="chevron-forward" size={18} color="#98A2B3" style={{ alignSelf: "center" }} />}
    />
  );
}
