import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { PaymentsScreen } from "./PaymentsScreen";
import { ProviderPayoutDetailsScreen } from "./ProviderPayoutDetailsScreen";
import type { AdminPaymentsStackParamList } from "./screenTypes";

const Stack = createNativeStackNavigator<AdminPaymentsStackParamList>();

export function AdminPaymentsNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Payments" component={PaymentsScreen} />
      <Stack.Screen name="ProviderPayoutDetails" component={ProviderPayoutDetailsScreen} />
    </Stack.Navigator>
  );
}
