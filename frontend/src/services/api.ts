import axios from "axios";
import * as SecureStore from "expo-secure-store";

const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || "https://aiomitra-api.duckdns.org/api",
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync("kaamzo_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export async function saveToken(token: string): Promise<void> {
  await SecureStore.setItemAsync("kaamzo_token", token);
}

export async function clearToken(): Promise<void> {
  await SecureStore.deleteItemAsync("kaamzo_token");
}

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.error || error.message || "Could not reach the service";
  }
  return error instanceof Error ? error.message : "Something went wrong";
}

export default api;
