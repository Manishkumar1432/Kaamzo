import React from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, Card, Text, useTheme } from "react-native-paper";

export function Page({ children, scroll = true }: React.PropsWithChildren<{ scroll?: boolean }>) {
  return scroll
    ? <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">{children}</ScrollView>
    : <View style={styles.page}>{children}</View>;
}

export function LoadingState() {
  return <View style={styles.center}><ActivityIndicator size="large" /><Text style={styles.muted}>Loading your workspace…</Text></View>;
}

export function EmptyState({ title, body, action, onAction }: { title: string; body: string; action?: string; onAction?: () => void }) {
  const theme = useTheme();
  return (
    <Card style={styles.empty}>
      <Card.Content style={styles.center}>
        <Text variant="titleMedium">{title}</Text>
        <Text style={[styles.muted, { textAlign: "center" }]}>{body}</Text>
        {action && onAction ? <Button mode="contained" onPress={onAction} style={{ marginTop: 12, backgroundColor: theme.colors.primary }}>{action}</Button> : null}
      </Card.Content>
    </Card>
  );
}

export const styles = StyleSheet.create({
  page: { padding: 18, paddingBottom: 32, gap: 14, flexGrow: 1, backgroundColor: "#F7F8FC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  muted: { color: "#667085", marginTop: 5 },
  empty: { borderRadius: 18, backgroundColor: "white", marginTop: 12 },
  heading: { color: "#172B4D", fontWeight: "700" },
  section: { marginTop: 4, marginBottom: 4 },
});
