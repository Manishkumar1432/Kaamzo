import { useCallback, useEffect, useState } from "react";
import { StyleProp, TextStyle, View } from "react-native";
import { Controller, useForm } from "react-hook-form";
import { Button, Card, Chip, SegmentedButtons, Text, TextInput, useTheme } from "react-native-paper";
import { RouteProp, useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import api, { errorMessage } from "../services/api";
import { Page } from "../components/Screen";
import { colors } from "../theme";
import type { Category, RequestForm, CustomerTabs } from "./screenTypes";
import { TopHeader, styles } from "./shared";

export function RequestScreen() {
  const navigation = useNavigation<BottomTabNavigationProp<CustomerTabs>>();
  const theme = useTheme();
  const route = useRoute<RouteProp<CustomerTabs, "NewRequest">>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { control, handleSubmit, reset, setValue } = useForm<RequestForm>({
    defaultValues: { categoryId: "", description: "", address: "", landmark: "", pincode: "",     preferredDate: new Date().toISOString().slice(0, 10), preferredTime: "Morning" },
  });
  useEffect(() => { api.get("/categories").then((response) => setCategories(response.data)).catch((reason) => setError(errorMessage(reason))); }, []);
  useFocusEffect(useCallback(() => {
    if (route.params?.categoryId) setValue("categoryId", route.params.categoryId);
  }, [route.params?.categoryId, setValue]));

  async function submit(values: RequestForm) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const response = await api.post("/bookings", { ...values, preferredDate: `${values.preferredDate}T12:00:00` });
      setSuccess(`Request ${response.data.bookingId} has been sent to our team.`);
      reset({ categoryId: "", description: "", address: "", landmark: "", pincode: "", preferredDate: new Date().toISOString().slice(0, 10), preferredTime: "Morning" });
      navigation.setParams({ categoryId: undefined });
    } catch (reason) { setError(errorMessage(reason)); }
    finally { setBusy(false); }
  }

  const field = (name: keyof RequestForm, label: string, rules: object = {}, multiline = false, inputStyle?: StyleProp<TextStyle>) => (
    <Controller key={name} control={control} name={name} rules={rules} render={({ field: input, fieldState }) => (
      <TextInput
        label={label} mode="outlined" value={input.value} onChangeText={input.onChange} onBlur={input.onBlur}
        error={Boolean(fieldState.error)} multiline={multiline} numberOfLines={multiline ? 4 : 1}
        keyboardType={name === "pincode" ? "number-pad" : "default"}
        style={inputStyle}
      />
    )} />
  );
  return (
    <Page>
      <TopHeader eyebrow="Tell us what you need" title="Request a service" detail="Your request goes to our admin team, who will coordinate a verified provider." />
      <Card style={styles.formCard}><Card.Content style={{ gap: 14 }}>
        <Controller control={control} name="categoryId" rules={{ required: true }} render={({ field: input }) => (
          <View style={{ gap: 8 }}><Text variant="labelLarge">Service category</Text><View style={styles.categoryGrid}>{categories.map((category) => (
            <Chip key={category._id} selected={input.value === category._id} onPress={() => input.onChange(category._id)}>{category.name}</Chip>
          ))}</View></View>
        )} />
        {field("description", "Describe the issue", { required: true, minLength: 10 }, true)}
        {field("address", "Service address", { required: true, minLength: 5 })}
        <View style={[styles.inline, { flexWrap: "nowrap", gap: 6 }]}>
          {field("landmark", "Landmark", { required: true, minLength: 2 }, false, { flex: 1 })}
          {field("pincode", "Pincode", { required: true, minLength: 3 }, false, { flex: 1 })}
        </View>
        {field("preferredDate", "Preferred date (YYYY-MM-DD)", { required: true })}
        <Controller control={control} name="preferredTime" render={({ field: input }) => (
          <View style={{ gap: 8 }}><Text variant="labelLarge">Preferred time</Text><SegmentedButtons value={input.value} onValueChange={input.onChange} buttons={[
            { value: "Morning", label: "Morning" }, { value: "Afternoon", label: "Afternoon" }, { value: "Evening", label: "Evening" },
          ]} /></View>
        )} />
        {error ? <Text style={{ color: theme.colors.error }}>{error}</Text> : null}
        {success ? <Text style={{ color: theme.dark ? "#86EFAC" : colors.success }}>{success}</Text> : null}
        <Button mode="contained" loading={busy} disabled={busy} onPress={() => { void handleSubmit(submit)(); }} contentStyle={{ height: 48 }}>Send request</Button>
      </Card.Content></Card>
    </Page>
  );
}
