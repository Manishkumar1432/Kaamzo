import { Image, View } from "react-native";
import { Button, Card, Text } from "react-native-paper";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { Page } from "../components/Screen";
import { TopHeader } from "./shared";

export function PaymentQrScreen() {
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>();

  return (
    <Page>
      <Button icon="arrow-left" onPress={() => navigation.goBack()} style={{ alignSelf: "flex-start" }}>
        Back to feedback
      </Button>
      <TopHeader eyebrow="PhonePe payment" title="Scan to pay" detail="Open PhonePe and scan this QR code to pay." />
      <Card style={{ borderRadius: 20, elevation: 2, marginBottom: 32 }}>
        <Card.Content style={{ alignItems: "center", gap: 8, padding: 12 }}>
          <Image
            source={require("../../assets/feedback-payment-qr.jpeg")}
            style={{ width: "100%", aspectRatio: 840 / 1600, maxHeight: 480, alignSelf: "center" }}
            resizeMode="contain"
            accessibilityLabel="PhonePe payment QR code"
          />
          <View style={{ alignItems: "center", gap: 4 }}>
            <Text variant="titleMedium" style={{ fontWeight: "700" }}>PhonePe QR payment</Text>
            <Text style={{ textAlign: "center" }}>After payment, return to your feedback.</Text>
          </View>
        </Card.Content>
      </Card>
    </Page>
  );
}
