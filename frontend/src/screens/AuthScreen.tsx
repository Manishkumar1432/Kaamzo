import React, { useEffect, useState } from "react";
import { Image, Linking, StyleSheet, View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import { Button, Card, SegmentedButtons, Text, TextInput, useTheme } from "react-native-paper";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { Page } from "../components/Screen";
import { colors } from "../theme";

type AuthValues = {
  name: string;
  email: string;
  phone: string;
  password: string;
  address: string;
  city: string;
  pincode: string;
  categoryIds: string[];
  token: string;
  experienceYears: string;
  skills: string;
};

const emptyValues: AuthValues = { name: "", email: "", phone: "", password: "", address: "", city: "", pincode: "", categoryIds: [], token: "", experienceYears: "", skills: "" };

export function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const theme = useTheme();
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [role, setRole] = useState<"customer" | "provider">("customer");
  const [categories, setCategories] = useState<Array<{ _id: string; name: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { control, handleSubmit, reset, getValues } = useForm<AuthValues>({ defaultValues: emptyValues });

  useEffect(() => {
    api.get("/categories").then((response) => setCategories(response.data)).catch(() => undefined);
  }, []);
  useEffect(() => {
    const acceptResetLink = (url: string | null | undefined) => {
      if (!url || !url.startsWith("aiomitra://reset-password")) return;
      const token = new URL(url).searchParams.get("token");
      if (token) {
        setMode("reset");
        reset({ ...emptyValues, token });
        setError("");
      }
    };
    void Linking.getInitialURL().then(acceptResetLink);
    const subscription = Linking.addEventListener("url", ({ url }) => acceptResetLink(url));
    return () => subscription.remove();
  }, [reset]);

  async function submit(values: AuthValues) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "reset") {
        const response = await api.post("/auth/reset-password", { token: values.token, password: values.password });
        setMode("login");
        reset(emptyValues);
        setNotice(response.data.message);
      } else if (mode === "login") {
        await signIn(values.email.trim(), values.password);
      } else {
        await signUp({
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          password: values.password,
          role,
          ...(role === "provider" ? {
            address: values.address.trim(),
            pincode: values.pincode.trim(),
            categoryIds: values.categoryIds,
            skills: values.skills.split(",").map((skill) => skill.trim()).filter(Boolean),
            experienceYears: Number(values.experienceYears || 0),
          } : { address: values.address.trim(), city: values.city.trim(), pincode: values.pincode.trim() }),
        });
      }
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    const email = getValues("email").trim();
    if (!email) {
      setError("Enter your email above first.");
      return;
    }
    try {
      const response = await api.post("/auth/forgot-password", { email });
      setNotice(response.data.message);
      setError("");
    } catch (requestError) {
      setError(errorMessage(requestError));
    }
  }

  const field = (name: keyof AuthValues, label: string, rules: object = {}, secureTextEntry = false) => (
    <Controller
      key={name}
      control={control}
      name={name}
      rules={rules}
      render={({ field: input, fieldState }) => (
        <TextInput
          label={label}
          mode="outlined"
          value={typeof input.value === "string" ? input.value : ""}
          onChangeText={input.onChange}
          onBlur={input.onBlur}
          secureTextEntry={secureTextEntry && !showPassword}
          right={secureTextEntry ? (
            <TextInput.Icon
              icon={showPassword ? "eye-off" : "eye"}
              onPress={() => setShowPassword((visible) => !visible)}
              accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            />
          ) : undefined}
          autoCapitalize={name === "email" ? "none" : "sentences"}
          keyboardType={name === "email" ? "email-address" : name === "phone" || name === "pincode" ? "phone-pad" : "default"}
          error={Boolean(fieldState.error)}
        />
      )}
    />
  );

  return (
    <Page>
        <View style={styles.brand}>
          <Image
            source={require("../../assets/kaamzo-logo.png")}
            style={styles.logoImage}
            resizeMode="contain"
            accessibilityLabel="Kaamzo Home Services"
          />
        </View>
        <Card style={styles.card}>
          <Card.Content style={{ gap: 14 }}>
            {mode !== "reset" ? <SegmentedButtons
              value={mode}
              onValueChange={(value) => { setMode(value as "login" | "signup"); reset(emptyValues); setError(""); setNotice(""); }}
              buttons={[{ value: "login", label: "Sign in" }, { value: "signup", label: "Create account" }]}
            /> : null}
            {mode === "reset" ? (
              <>
                <Text variant="titleMedium" style={styles.title}>Choose a new password</Text>
                {field("token", "Reset token", { required: true })}
              </>
            ) : null}
            {mode === "signup" ? (
              <>
                <Text variant="titleMedium" style={styles.title}>Join Kaamzo</Text>
                <SegmentedButtons
                  value={role}
                  onValueChange={(value) => setRole(value as "customer" | "provider")}
                  buttons={[{ value: "customer", label: "Customer" }, { value: "provider", label: "Service provider" }]}
                />
                {field("name", "Full name", { required: "Name is required", minLength: 2 })}
                {field("phone", "Mobile number", { required: "Mobile number is required", minLength: 7 })}
                {field("address", "Address", { required: "Address is required" })}
                {role === "customer" ? field("city", "City", { required: "City is required" }) : null}
                {field("pincode", "Pincode", { required: "Pincode is required", minLength: 3 })}
                {role === "provider" ? (
                  <View style={{ gap: 8 }}>
                    {field("experienceYears", "Years of experience", { pattern: /^\d*$/ })}
                    {field("skills", "Skills (comma separated)")}
                    <Text variant="labelLarge">Your services (select all that apply)</Text>
                    <View style={styles.categoryGrid}>
                      {categories.map((category) => (
                        <Controller key={category._id} control={control} name="categoryIds" render={({ field: selection }) => {
                          const selected = selection.value.includes(category._id);
                          return <Button mode={selected ? "contained-tonal" : "outlined"} compact onPress={() => selection.onChange(selected ? selection.value.filter((id) => id !== category._id) : [...selection.value, category._id])}>{category.name}</Button>;
                        }} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            ) : mode === "login" ? (
              <View style={styles.welcome}>
                <Text variant="titleLarge" style={styles.title}>Welcome back</Text>
                <Text style={styles.subtitle}>Book trusted local professionals with support from the Kaamzo team.</Text>
              </View>
            ) : null}
            {mode !== "reset" ? field("email", "Email address", { required: "Email is required", pattern: { value: /^\S+@\S+\.\S+$/, message: "Enter a valid email" } }) : null}
            {field("password", "Password (10+ characters)", { required: "Password is required", minLength: 10 }, true)}
            {error ? <Text style={{ color: theme.colors.error }}>{error}</Text> : null}
            {notice ? <Text style={{ color: theme.dark ? "#86EFAC" : colors.success }}>{notice}</Text> : null}
            <Button mode="contained" loading={busy} disabled={busy} onPress={() => { void handleSubmit(submit)(); }} contentStyle={{ height: 48 }}>
              {mode === "login" ? "Sign in" : mode === "reset" ? "Update password" : "Create account"}
            </Button>
            {mode === "login" ? <Button onPress={forgotPassword}>Forgot password?</Button> : null}
          </Card.Content>
        </Card>
    </Page>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", paddingVertical: 8 },
  logoImage: { width: 176, height: 176 },
  card: { borderRadius: 20, elevation: 3, shadowColor: "#172B4D", shadowOpacity: 0.06, shadowOffset: { width: 0, height: 5 }, shadowRadius: 14 },
  welcome: { gap: 4 },
  title: { fontWeight: "800" },
  subtitle: { lineHeight: 20 },
  footnote: { textAlign: "center" },
  categoryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
});
