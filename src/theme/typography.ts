import { Platform, type TextStyle } from "react-native";

export const F = {
  regular: "PlusJakartaSans-Regular",
  medium: "PlusJakartaSans-Medium",
  semibold: "PlusJakartaSans-SemiBold",
  bold: "PlusJakartaSans-Bold",
  extrabold: "PlusJakartaSans-ExtraBold",
} as const;

export const FONT_ASSETS = {
  [F.regular]: require("../../assets/fonts/PlusJakartaSans-Regular.ttf"),
  [F.medium]: require("../../assets/fonts/PlusJakartaSans-Medium.ttf"),
  [F.semibold]: require("../../assets/fonts/PlusJakartaSans-SemiBold.ttf"),
  [F.bold]: require("../../assets/fonts/PlusJakartaSans-Bold.ttf"),
  [F.extrabold]: require("../../assets/fonts/PlusJakartaSans-ExtraBold.ttf"),
} as const;

export function fontFamilyForWeight(weight?: TextStyle["fontWeight"]): string {
  switch (weight) {
    case "500":
      return F.medium;
    case "600":
      return F.semibold;
    case "700":
    case "bold":
      return F.bold;
    case "800":
    case "900":
      return F.extrabold;
    default:
      return F.regular;
  }
}

/**
 * Automatically attaches the matching static Plus Jakarta Sans weight family to
 * every text-bearing entry in a StyleSheet definition. On Android, strips the
 * raw `fontWeight` so Android renders the exact static TTF rather than
 * synthesizing faux bold.
 */
export function applyBrandTypography<T extends Record<string, object>>(
  styles: T,
): T {
  const out: Record<string, object> = {};
  for (const key of Object.keys(styles)) {
    const raw = styles[key] as Record<string, unknown>;
    const isTextStyle =
      raw != null &&
      typeof raw === "object" &&
      ("fontSize" in raw ||
        "fontWeight" in raw ||
        "lineHeight" in raw ||
        "letterSpacing" in raw ||
        "fontVariant" in raw) &&
      !("fontFamily" in raw);

    if (isTextStyle) {
      const weight = raw.fontWeight as TextStyle["fontWeight"] | undefined;
      const family = fontFamilyForWeight(weight);
      if (Platform.OS === "android") {
        const { fontWeight: _omit, ...rest } = raw;
        out[key] = { ...rest, fontFamily: family };
      } else {
        out[key] = { ...raw, fontFamily: family };
      }
    } else {
      out[key] = raw;
    }
  }
  return out as T;
}
