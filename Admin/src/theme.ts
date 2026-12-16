import { MD3DarkTheme, MD3LightTheme } from "react-native-paper";

export type ThemeMode = "light" | "dark";

export const colors = {
  primary: "#2563EB",
  accent: "#F97316",
  background: "#F4F7FF",
  surface: "#FFFFFF",
  ink: "#172B4D",
  text: "#344054",
  muted: "#667085",
  blueTint: "#EAF1FF",
  blueBorder: "#C9D8FF",
  orangeTint: "#FFF1E6",
  danger: "#B42332",
  success: "#16754C",
};

export const appTheme = {
  ...MD3LightTheme,
  roundness: 5,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.primary,
    onPrimary: colors.surface,
    primaryContainer: colors.blueTint,
    onPrimaryContainer: "#1E3A8A",
    secondary: colors.accent,
    onSecondary: colors.surface,
    secondaryContainer: colors.orangeTint,
    onSecondaryContainer: "#9A3412",
    background: colors.background,
    surface: colors.surface,
    surfaceVariant: "#F1F5FB",
    outline: "#CBD5E1",
  },
};

export const darkTheme = {
  ...MD3DarkTheme,
  roundness: 5,
  colors: {
    ...MD3DarkTheme.colors,
    primary: colors.primary,
    onPrimary: "#FFFFFF",
    primaryContainer: "#1E3A8A",
    onPrimaryContainer: "#DBEAFE",
    secondary: colors.accent,
    onSecondary: "#1C1917",
    secondaryContainer: "#7C2D12",
    onSecondaryContainer: "#FFEDD5",
    background: "#0B1220",
    surface: "#111B2E",
    surfaceVariant: "#1E293B",
    onSurface: "#E5E7EB",
    onSurfaceVariant: "#CBD5E1",
    outline: "#475569",
    error: "#FCA5A5",
  },
};
