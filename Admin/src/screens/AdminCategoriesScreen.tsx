import { useState } from "react";
import { View } from "react-native";
import { Button, Card, Text, TextInput } from "react-native-paper";
import api, { errorMessage } from "../services/api";
import { LoadingState, Page } from "../components/Screen";
import type { Category } from "./screenTypes";
import { useRequest, TopHeader, ErrorBanner, styles } from "./shared";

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

function categoryIcon(icon: string): string {
  return legacyCategoryIcons[icon] || (icon && !/^[a-z0-9-]+$/i.test(icon) ? icon : "🛠️");
}

export function AdminCategoriesScreen() {
  const categories = useRequest<Category[]>("/admin/categories");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function createCategory() {
    const trimmed = name.trim();
    if (trimmed.length < 2) return;
    setBusy(true);
    setError("");
    try {
      await api.post("/admin/categories", {
        name: trimmed,
        slug: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
        icon: icon.trim(),
        description: description.trim(),
      });
      setName("");
      setDescription("");
      setIcon("");
      await categories.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }
  async function toggleCategory(category: Category & { isActive?: boolean }) {
    try {
      await api.patch(`/admin/categories/${category._id}`, { isActive: category.isActive === false });
      await categories.reload(true);
    } catch (reason) { setError(errorMessage(reason)); }
  }
  return (
    <Page>
      <TopHeader eyebrow="Admin workspace" title="Service categories" detail="Manage the active services available to customers and providers." />
      <ErrorBanner message={error || categories.error} retry={() => void categories.reload(true)} />
      <Card style={styles.formCard}><Card.Content style={{ gap: 10 }}>
        <Text variant="titleMedium" style={{ fontWeight: "700" }}>Add a category</Text>
        <TextInput mode="outlined" label="Category name" value={name} onChangeText={setName} />
        <TextInput mode="outlined" label="Short description (optional)" value={description} onChangeText={setDescription} />
        <TextInput
          mode="outlined"
          label="Service icon (type or paste emoji)"
          placeholder="e.g. 🔧"
          value={icon}
          onChangeText={setIcon}
          maxLength={40}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Button mode="contained" loading={busy} disabled={busy || name.trim().length < 2 || !icon.trim()} onPress={() => void createCategory()}>Add service</Button>
      </Card.Content></Card>
      {categories.loading ? <LoadingState /> : (categories.data || []).map((category) => (
        <Card key={category._id} style={styles.bookingCard}><Card.Content style={styles.between}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
            <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "#FFF1E6" }}>
              <Text style={{ fontSize: 22 }}>{categoryIcon(category.icon)}</Text>
            </View>
            <View><Text variant="titleMedium" style={{ fontWeight: "700" }}>{category.name}</Text><Text style={styles.mutedSmall}>{category.isActive === false ? "Inactive" : "Active"}</Text></View>
          </View>
          <Button compact onPress={() => void toggleCategory(category)}>{category.isActive === false ? "Activate" : "Deactivate"}</Button>
        </Card.Content></Card>
      ))}
    </Page>
  );
}
