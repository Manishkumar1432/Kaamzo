import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { Button, Card, Text, TextInput, useTheme } from "react-native-paper";
import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";
import { Page } from "../components/Screen";
import { colors } from "../theme";

export function AdminAuthScreen() {
  const { signIn } = useAuth();
  const theme = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await signIn(email.trim(), password);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    if (!email.trim()) {
      setError("Enter your admin email address first.");
      return;
    }
    try {
      const response = await api.post("/auth/forgot-password", { email: email.trim() });
      setNotice(response.data.message);
      setError("");
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Page>
        <View style={styles.brand}>
          <Image source={require("../../assets/aiomitra-logo.png")} style={styles.logo} resizeMode="contain" accessibilityLabel="AioMitra" />
          <Text variant="headlineSmall" style={styles.title}>Admin sign in</Text>
          <Text style={styles.subtitle}>Sign in with an administrator account to manage Kaamzo operations.</Text>
        </View>
        <Card style={styles.card}>
          <Card.Content style={{ gap: 14 }}>
            <TextInput
              mode="outlined"
              label="Admin email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <TextInput
              mode="outlined"
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              right={<TextInput.Icon icon={showPassword ? "eye-off" : "eye"} onPress={() => setShowPassword((visible) => !visible)} accessibilityLabel={showPassword ? "Hide password" : "Show password"} />}
              autoComplete="current-password"
            />
            {error ? <Text style={{ color: theme.colors.error }}>{error}</Text> : null}
            {notice ? <Text style={{ color: colors.success }}>{notice}</Text> : null}
            <Button mode="contained" loading={busy} disabled={busy || !email.trim() || !password} onPress={() => void submit()}>
              Sign in
            </Button>
            <Button onPress={() => void forgotPassword()}>Forgot password?</Button>
            <Text variant="bodySmall" style={styles.footnote}>Admin accounts are created by your service administrator.</Text>
          </Card.Content>
        </Card>
      </Page>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: "center", gap: 8, paddingVertical: 8 },
  logo: { width: 144, height: 144 },
  title: { color: colors.ink, fontWeight: "800" },
  subtitle: { textAlign: "center" },
  card: { borderRadius: 24, elevation: 3 },
  footnote: { textAlign: "center" },
});
