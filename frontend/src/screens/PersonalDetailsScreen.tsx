import { useCallback, useState } from "react";
import { View } from "react-native";
import { Button, Card, Divider, Switch, Text, TextInput, useTheme } from "react-native-paper";
import { NavigationProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { LoadingState, Page } from "../components/Screen";
import { colors } from "../theme";
import { TopHeader, ErrorBanner, styles } from "./shared";

export function PersonalDetailsScreen() {
  const { user, refreshUser } = useAuth();
  const theme = useTheme();
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();
  const [profile, setProfile] = useState<Record<string, unknown> | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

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
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  const provider = user?.role === "provider";
  const customer = user?.role === "customer";
  const address = typeof profile?.address === "string" ? profile.address : "";
  const city = typeof profile?.city === "string" ? profile.city : "";
  const pincode = typeof profile?.pincode === "string" ? profile.pincode : "";
  const skills = Array.isArray(profile?.skills) ? (profile.skills as string[]).join(", ") : "";
  const experience = typeof profile?.experienceYears === "number" ? String(profile.experienceYears) : "0";
  const available = profile?.availability !== "unavailable";
  const bankName = typeof profile?.bankName === "string" ? profile.bankName : "";
  const accountHolderName = typeof profile?.accountHolderName === "string" ? profile.accountHolderName : "";
  const bankAccountNumber = typeof profile?.bankAccountNumber === "string" ? profile.bankAccountNumber : "";
  const ifscCode = typeof profile?.ifscCode === "string" ? profile.ifscCode : "";
  const paymentMobileNumber = typeof profile?.paymentMobileNumber === "string" ? profile.paymentMobileNumber : "";

  return (
    <Page keyboardAware>
      <Button compact icon="arrow-left" onPress={() => navigation.goBack()}>Back to profile</Button>
      <TopHeader eyebrow="Account" title="Personal details" detail="Update your contact and service information." />
      {error ? <ErrorBanner message={error} retry={() => void loadProfile()} /> : null}
      {saved ? <Text style={{ color: theme.dark ? "#86EFAC" : colors.success, marginHorizontal: 4, fontWeight: "600" }}>{saved}</Text> : null}
      {loadingProfile ? <LoadingState /> : (
        <ProfileEditor
          key={`${user?.name}-${user?.phone}-${JSON.stringify(profile)}`}
          name={user?.name || ""}
          phone={user?.phone || ""}
          address={address}
          city={city}
          pincode={pincode}
          provider={provider}
          customer={customer}
          skills={skills}
          experience={experience}
          available={available}
          bankName={bankName}
          accountHolderName={accountHolderName}
          bankAccountNumber={bankAccountNumber}
          ifscCode={ifscCode}
          paymentMobileNumber={paymentMobileNumber}
          busy={busy}
          onSave={updateProfile}
        />
      )}
    </Page>
  );
}

function ProfileEditor({ name, phone, address, city, pincode, provider, customer, skills, experience, available, bankName, accountHolderName, bankAccountNumber, ifscCode, paymentMobileNumber, busy, onSave }: {
  name: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  provider: boolean;
  customer: boolean;
  skills: string;
  experience: string;
  available: boolean;
  bankName: string;
  accountHolderName: string;
  bankAccountNumber: string;
  ifscCode: string;
  paymentMobileNumber: string;
  busy: boolean;
  onSave: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [nameValue, setNameValue] = useState(name);
  const [phoneValue, setPhoneValue] = useState(phone);
  const [addressValue, setAddressValue] = useState(address);
  const [cityValue, setCityValue] = useState(city);
  const [pincodeValue, setPincodeValue] = useState(pincode);
  const [skillsValue, setSkillsValue] = useState(skills);
  const [experienceValue, setExperienceValue] = useState(experience);
  const [availableValue, setAvailableValue] = useState(available);
  const [bankNameValue, setBankNameValue] = useState(bankName);
  const [accountHolderNameValue, setAccountHolderNameValue] = useState(accountHolderName);
  const [bankAccountNumberValue, setBankAccountNumberValue] = useState(bankAccountNumber);
  const [ifscCodeValue, setIfscCodeValue] = useState(ifscCode);
  const [paymentMobileNumberValue, setPaymentMobileNumberValue] = useState(paymentMobileNumber);

  return (
    <Card style={styles.formCard}>
      <Card.Content style={{ gap: 12 }}>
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
          <Divider />
          <TextInput mode="outlined" label="Skills (comma separated)" value={skillsValue} onChangeText={setSkillsValue} />
          <TextInput mode="outlined" label="Years of experience" value={experienceValue} onChangeText={setExperienceValue} keyboardType="number-pad" />
          <View style={styles.between}><Text>Available for assignments</Text><Switch value={availableValue} onValueChange={setAvailableValue} /></View>
          <Divider />
          <Text variant="titleSmall" style={{ fontWeight: "700" }}>Bank and online payment details</Text>
          <Text style={styles.mutedSmall}>Complete all five fields to reach 100% profile strength.</Text>
          <TextInput mode="outlined" label="Bank name" value={bankNameValue} onChangeText={setBankNameValue} autoCapitalize="words" />
          <TextInput mode="outlined" label="Account holder name" value={accountHolderNameValue} onChangeText={setAccountHolderNameValue} autoCapitalize="words" />
          <TextInput mode="outlined" label="Bank account number" value={bankAccountNumberValue} onChangeText={setBankAccountNumberValue} keyboardType="number-pad" secureTextEntry />
          <TextInput mode="outlined" label="IFSC code" value={ifscCodeValue} onChangeText={(value) => setIfscCodeValue(value.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={11} />
          <TextInput mode="outlined" label="Online payment mobile number" value={paymentMobileNumberValue} onChangeText={setPaymentMobileNumberValue} keyboardType="phone-pad" placeholder="+91XXXXXXXXXX" />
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
              bankName: bankNameValue.trim(),
              accountHolderName: accountHolderNameValue.trim(),
              bankAccountNumber: bankAccountNumberValue.trim(),
              ifscCode: ifscCodeValue.trim().toUpperCase(),
              paymentMobileNumber: paymentMobileNumberValue.trim(),
            } : {}),
          })}
        >
          Save changes
        </Button>
      </Card.Content>
    </Card>
  );
}
