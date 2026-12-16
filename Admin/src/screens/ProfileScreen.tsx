import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { Avatar, Button, Card, Chip, Divider, ProgressBar, Switch, Text, TextInput, useTheme } from "react-native-paper";
import { Ionicons } from "@expo/vector-icons";
import { NavigationProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { useThemeMode } from "../context/ThemeModeContext";
import api, { errorMessage } from "../services/api";
import { LoadingState, Page, styles as shared } from "../components/Screen";
import { colors } from "../theme";
import { TopHeader, ErrorBanner, styles } from "./shared";

export function ProfileScreen() {
  const { user, signOut, refreshUser } = useAuth();
  const { mode, ready: themeReady, toggleMode } = useThemeMode();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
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
  async function updateProfile(values: Record<string, unknown>) {
    setBusy(true);
    setError("");
    setSaved("");
    try {
      await api.patch("/auth/profile", values);
      const response = await api.get("/auth/me");
      setProfile(response.data.profile);
      await refreshUser();
      setSaved("Your profile has been updated.");
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function toggleAppearance() {
    setAppearanceError("");
    try {
      await toggleMode();
    } catch (reason) {
      console.error("Could not save appearance preference", reason);
      setAppearanceError("Could not save appearance preference. Please try again.");
    }
  }
  const roleLabel = user?.role === "provider" ? "Service provider" : user?.role === "admin" ? "Administrator" : "Customer";
  const initials = (user?.name || "Kaamzo").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const profileAddress = typeof profile?.address === "string" ? profile.address : "";
  const profileCity = typeof profile?.city === "string" ? profile.city : "";
  const profilePincode = typeof profile?.pincode === "string" ? profile.pincode : "";
  const profileSkills = Array.isArray(profile?.skills) ? (profile.skills as string[]).join(", ") : "";
  const profileExperience = typeof profile?.experienceYears === "number" ? String(profile.experienceYears) : "0";
  const isAvailable = profile?.availability !== "unavailable";
  const provider = user?.role === "provider";
  const customer = user?.role === "customer";
  const completionItems = [
    Boolean(user?.name),
    Boolean(user?.email),
    Boolean(user?.phone),
    user?.role === "admin" || Boolean(profileAddress),
    user?.role === "admin" || Boolean(profilePincode),
    !customer || Boolean(profileCity),
    !provider || Boolean(profileSkills),
    !provider || profile?.experienceYears !== undefined,
    !provider || (Array.isArray(profile?.categoryIds) && profile.categoryIds.length > 0),
  ];
  const completion = Math.round((completionItems.filter(Boolean).length / completionItems.length) * 100);
  const quickActions: Array<{ title: string; route: string; icon: keyof typeof Ionicons.glyphMap }> = user?.role === "provider"
    ? [
      { title: "My jobs", route: "Jobs", icon: "briefcase-outline" },
      { title: "Admin chat", route: "Messages", icon: "chatbubble-ellipses-outline" },
      { title: "Alerts", route: "Notifications", icon: "notifications-outline" },
    ]
    : user?.role === "admin"
      ? []
      : [
        { title: "My requests", route: "Requests", icon: "receipt-outline" },
        { title: "Admin chat", route: "Messages", icon: "chatbubble-ellipses-outline" },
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
      {saved ? <Text style={{ color: theme.dark ? "#86EFAC" : colors.success, marginHorizontal: 4, fontWeight: "600" }}>{saved}</Text> : null}
      {loadingProfile ? <LoadingState /> : (
        <ProfileEditor
          key={`${user?.name}-${user?.phone}-${JSON.stringify(profile)}`}
          name={user?.name || ""}
          phone={user?.phone || ""}
          address={profileAddress}
          city={profileCity}
          pincode={profilePincode}
          provider={provider}
          customer={customer}
          skills={profileSkills}
          experience={profileExperience}
          available={isAvailable}
          busy={busy}
          onSave={updateProfile}
        />
      )}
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
      {quickActions.length ? (
        <>
          <Text variant="titleMedium" style={shared.heading}>Quick access</Text>
          <View style={styles.profileQuickGrid}>
            {quickActions.map((action) => (
              <Card key={action.route} style={styles.profileQuickCard} onPress={() => navigation.navigate(action.route)}>
                <Card.Content style={styles.profileQuickContent}>
                  <Ionicons name={action.icon} size={22} color={colors.primary} />
                  <Text variant="labelLarge" style={{ flex: 1 }}>{action.title}</Text>
                  <Ionicons name="chevron-forward" size={18} color="#98A2B3" />
                </Card.Content>
              </Card>
            ))}
          </View>
        </>
      ) : null}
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

function ProfileEditor({ name, phone, address, city, pincode, provider, customer, skills, experience, available, busy, onSave }: {
  name: string; phone: string; address: string; city: string; pincode: string; provider: boolean; customer: boolean;
  skills: string; experience: string; available: boolean; busy: boolean; onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [nameValue, setNameValue] = useState(name);
  const [phoneValue, setPhoneValue] = useState(phone);
  const [addressValue, setAddressValue] = useState(address);
  const [cityValue, setCityValue] = useState(city);
  const [pincodeValue, setPincodeValue] = useState(pincode);
  const [skillsValue, setSkillsValue] = useState(skills);
  const [experienceValue, setExperienceValue] = useState(experience);
  const [availableValue, setAvailableValue] = useState(available);
  return (
    <Card style={styles.formCard}>
      <Card.Content style={{ gap: 12 }}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Personal details</Text>
        <TextInput mode="outlined" label="Full name" value={nameValue} onChangeText={setNameValue} />
        <TextInput mode="outlined" label="Mobile number" value={phoneValue} onChangeText={setPhoneValue} keyboardType="phone-pad" />
        {provider || customer ? <>
          <Divider />
          <Text variant="titleSmall" style={{ fontWeight: "700" }}>{provider ? "Service details" : "Home address"}</Text>
          <TextInput mode="outlined" label="Address" value={addressValue} onChangeText={setAddressValue} />
          {customer ? <TextInput mode="outlined" label="City" value={cityValue} onChangeText={setCityValue} /> : null}
          <TextInput mode="outlined" label="Pincode" value={pincodeValue} onChangeText={setPincodeValue} />
        </> : null}
        {provider ? <>
          <TextInput mode="outlined" label="Skills (comma separated)" value={skillsValue} onChangeText={setSkillsValue} />
          <TextInput mode="outlined" label="Years of experience" value={experienceValue} onChangeText={setExperienceValue} keyboardType="number-pad" />
          <View style={styles.between}><Text>Available for assignments</Text><Switch value={availableValue} onValueChange={setAvailableValue} /></View>
        </> : null}
        <Button
          mode="contained"
          icon="content-save-outline"
          loading={busy}
          disabled={busy || nameValue.trim().length < 2 || phoneValue.trim().length < 7}
          onPress={() => void onSave({
            name: nameValue.trim(),
            phone: phoneValue.trim(),
            ...(provider || customer ? { address: addressValue.trim(), pincode: pincodeValue.trim() } : {}),
            ...(customer ? { city: cityValue.trim() } : {}),
            ...(provider ? {
              skills: skillsValue.split(",").map((skill) => skill.trim()).filter(Boolean),
              experienceYears: Number(experienceValue),
              availability: availableValue ? "available" : "unavailable",
            } : {}),
          })}
        >
          Save changes
        </Button>
      </Card.Content>
    </Card>
  );
}
