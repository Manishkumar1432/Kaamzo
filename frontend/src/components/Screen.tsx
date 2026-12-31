import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Card, Text, useTheme } from "react-native-paper";

export function Page({ children, scroll = true, keyboardAware = false }: React.PropsWithChildren<{ scroll?: boolean; keyboardAware?: boolean }>) {
  const theme = useTheme();
  const pageStyle = [styles.page, { backgroundColor: theme.colors.background }];
  if (!scroll) return <View style={pageStyle}>{children}</View>;
  const content = (
    <ScrollView contentContainerStyle={pageStyle} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {children}
    </ScrollView>
  );
  return keyboardAware
    ? <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>{content}</KeyboardAvoidingView>
    : content;
}

export function LoadingState() {
  return <View style={styles.center}><ActivityIndicator size="large" /><Text style={styles.muted}>Loading your workspace…</Text></View>;
}

export function EmptyState({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <Card style={[styles.empty, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outline }]}>
      <Card.Content style={styles.center}>
        <Text variant="titleMedium">{title}</Text>
        <Text style={[styles.muted, { textAlign: "center" }]}>{body}</Text>
        {action && onAction ? <Button mode="contained" onPress={onAction} style={{ marginTop: 12, backgroundColor: theme.colors.primary }}>{action}</Button> : null}
      </Card.Content>
    </Card>
  );
}

export const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 36, gap: 16, flexGrow: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  muted: { marginTop: 5 },
  empty: { borderRadius: 16, marginTop: 12, borderWidth: 1, elevation: 1 },
  heading: { fontWeight: "700" },
  section: { marginTop: 4, marginBottom: 4 },
});
