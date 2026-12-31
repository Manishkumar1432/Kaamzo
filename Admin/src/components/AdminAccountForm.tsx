import { useState } from "react";
import { ActivityIndicator, Button, Card, Chip, Text, TextInput } from "react-native-paper";
import { View } from "react-native";
import api, { errorMessage } from "../services/api";
import type { Category } from "../screens/screenTypes";
import { useRequest, ErrorBanner, styles } from "../screens/shared";
import { colors } from "../theme";

type AccountRole = "customer" | "provider";

export function AdminAccountForm({ role, onCreated }: { role: AccountRole; onCreated: () => void }) {
  const categories = useRequest<Category[]>("/admin/categories");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [skills, setSkills] = useState("");
  const [experienceYears, setExperienceYears] = useState("0");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const activeCategories = (categories.data || []).filter((category) => category.isActive !== false);
  const skillList = skills.split(",").map((skill) => skill.trim()).filter(Boolean);
  const parsedExperience = Number(experienceYears);
  const providerFieldsValid = role !== "provider" || (
    address.trim().length > 0
    && pincode.trim().length >= 3
    && categoryIds.length > 0
    && Number.isInteger(parsedExperience)
    && parsedExperience >= 0
    && parsedExperience <= 60
  );
  const canSubmit = name.trim().length >= 2
    && email.trim().includes("@")
    && phone.trim().length >= 7
    && password.length >= 10
    && providerFieldsValid
    && (role !== "provider" || (!categories.loading && !categories.error && activeCategories.length > 0));

  function resetForm() {
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setAddress("");
    setCity("");
    setPincode("");
    setSkills("");
    setExperienceYears("0");
    setCategoryIds([]);
  }

  async function createAccount() {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api.post("/admin/users", {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
        ...(role === "provider"
          ? {
            address: address.trim(),
            pincode: pincode.trim(),
            categoryIds,
            skills: skillList,
            experienceYears: parsedExperience,
          }
          : {
            ...(address.trim() ? { address: address.trim() } : {}),
            ...(city.trim() ? { city: city.trim() } : {}),
            ...(pincode.trim() ? { pincode: pincode.trim() } : {}),
          }),
      });
      resetForm();
      setSuccess(`${role === "provider" ? "Provider" : "Customer"} account created. Share the initial password securely.`);
      onCreated();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.formCard}>
      <Card.Content style={{ gap: 10 }}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>
          {role === "provider" ? "New service provider" : "New customer"}
        </Text>
        <TextInput mode="outlined" label="Full name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={100} />
        <TextInput
          mode="outlined"
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={254}
        />
        <TextInput mode="outlined" label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} />
        <TextInput
          mode="outlined"
          label="Initial password (at least 10 characters)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          right={<TextInput.Icon icon={showPassword ? "eye-off" : "eye"} onPress={() => setShowPassword((visible) => !visible)} />}
        />
        {role === "provider" ? (
          <>
            <TextInput mode="outlined" label="Address" value={address} onChangeText={setAddress} maxLength={300} />
            <TextInput mode="outlined" label="Pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" maxLength={10} />
            <Text variant="labelLarge">Services</Text>
            {categories.loading ? <ActivityIndicator /> : null}
            <View style={styles.categoryGrid}>
              {activeCategories.map((category) => (
                <Chip
                  key={category._id}
                  selected={categoryIds.includes(category._id)}
                  onPress={() => setCategoryIds((current) => current.includes(category._id)
                    ? current.filter((id) => id !== category._id)
                    : current.length < 10 ? [...current, category._id] : current)}
                >
                  {category.name}
                </Chip>
              ))}
            </View>
            <ErrorBanner message={categories.error} retry={() => void categories.reload(true)} />
            <TextInput
              mode="outlined"
              label="Skills (comma-separated, optional)"
              value={skills}
              onChangeText={setSkills}
              autoCapitalize="sentences"
            />
            <TextInput
              mode="outlined"
              label="Experience in years"
              value={experienceYears}
              onChangeText={setExperienceYears}
              keyboardType="number-pad"
              maxLength={2}
            />
            <Text variant="bodySmall">New providers start with pending verification.</Text>
          </>
        ) : (
          <>
            <TextInput mode="outlined" label="Address (optional)" value={address} onChangeText={setAddress} maxLength={300} />
            <TextInput mode="outlined" label="City (optional)" value={city} onChangeText={setCity} maxLength={100} />
            <TextInput mode="outlined" label="Pincode (optional)" value={pincode} onChangeText={setPincode} keyboardType="number-pad" maxLength={10} />
          </>
        )}
        <ErrorBanner message={error} />
        {success ? <Text style={{ color: colors.success }}>{success}</Text> : null}
        <Button mode="contained" loading={busy} disabled={busy || !canSubmit} onPress={() => void createAccount()}>
          Create {role === "provider" ? "provider" : "customer"}
        </Button>
      </Card.Content>
    </Card>
  );
}
