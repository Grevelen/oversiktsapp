export type LiquidGlassMode = "native" | "fallback" | "reduced-transparency";

export type LiquidGlassStyle = "regular" | "clear" | "none";

export type LiquidGlassColorScheme = "auto" | "light" | "dark";

export type LiquidGlassVariant =
  | "nav"
  | "control"
  | "controlError"
  | "pill"
  | "heroAction"
  | "darkBar"
  | "sheetButton";

export type LiquidGlassAvailabilityInput = {
  platformOS: string;
  hasNativeModule: boolean;
  isLiquidGlassAvailable: boolean;
  isGlassEffectAPIAvailable: boolean;
  reduceTransparency: boolean;
};

export type LiquidGlassRecipe = {
  /** Native iOS 26+ UIGlassEffect style */
  glassEffectStyle: LiquidGlassStyle;
  /** Native UIUserInterfaceStyle override so glass matches Overs palette */
  colorScheme: LiquidGlassColorScheme;
  /** Subtle tint applied to the native UIGlassEffect */
  tintColor: string;
  /** Default interactivity for native touch specular highlight */
  defaultInteractive: boolean;
  /** Translucent frosted-chalk surface used on non-iOS 26 / OTA fallback */
  fallbackBackgroundColor: string;
  /** Subtle glass rim used in fallback mode */
  fallbackBorderColor: string;
  /** High-contrast solid surface used when Reduce Transparency is enabled */
  reducedBackgroundColor: string;
  /** Clear border used when Reduce Transparency is enabled */
  reducedBorderColor: string;
};

/**
 * Pure decision function for which rendering path Liquid Glass should use.
 * Respects Apple HIG accessibility (Reduce Transparency) and guards against
 * missing native modules during OTA updates on older binaries.
 */
export function resolveLiquidGlassMode(
  input: LiquidGlassAvailabilityInput,
): LiquidGlassMode {
  if (input.reduceTransparency) {
    return "reduced-transparency";
  }
  if (
    input.platformOS === "ios" &&
    input.hasNativeModule &&
    input.isLiquidGlassAvailable &&
    input.isGlassEffectAPIAvailable
  ) {
    return "native";
  }
  return "fallback";
}

/**
 * Curated glass recipes aligned with Overs' «Nordisk kalk & dyp skog» palette
 * (#F3F5F3 / #FFFFFF / #0B3427 / #0B6B50) and Apple iOS 26 HIG.
 */
const LIQUID_GLASS_RECIPES: Record<LiquidGlassVariant, LiquidGlassRecipe> = {
  nav: {
    glassEffectStyle: "regular",
    colorScheme: "light",
    tintColor: "rgba(255, 255, 255, 0.24)",
    defaultInteractive: false,
    fallbackBackgroundColor: "rgba(255, 255, 255, 0.88)",
    fallbackBorderColor: "rgba(15, 26, 23, 0.09)",
    reducedBackgroundColor: "#FFFFFF",
    reducedBorderColor: "#D2DBD6",
  },
  control: {
    glassEffectStyle: "regular",
    colorScheme: "light",
    tintColor: "rgba(255, 255, 255, 0.28)",
    defaultInteractive: true,
    fallbackBackgroundColor: "rgba(255, 255, 255, 0.84)",
    fallbackBorderColor: "rgba(15, 26, 23, 0.09)",
    reducedBackgroundColor: "#FFFFFF",
    reducedBorderColor: "#D2DBD6",
  },
  controlError: {
    glassEffectStyle: "regular",
    colorScheme: "light",
    tintColor: "rgba(179, 58, 58, 0.16)",
    defaultInteractive: true,
    fallbackBackgroundColor: "rgba(252, 236, 236, 0.90)",
    fallbackBorderColor: "rgba(179, 58, 58, 0.26)",
    reducedBackgroundColor: "#FCECEC",
    reducedBorderColor: "rgba(179, 58, 58, 0.36)",
  },
  pill: {
    glassEffectStyle: "regular",
    colorScheme: "light",
    tintColor: "rgba(255, 255, 255, 0.30)",
    defaultInteractive: true,
    fallbackBackgroundColor: "rgba(255, 255, 255, 0.86)",
    fallbackBorderColor: "rgba(15, 26, 23, 0.09)",
    reducedBackgroundColor: "#FFFFFF",
    reducedBorderColor: "#D2DBD6",
  },
  heroAction: {
    glassEffectStyle: "clear",
    colorScheme: "dark",
    tintColor: "rgba(255, 255, 255, 0.14)",
    defaultInteractive: true,
    fallbackBackgroundColor: "rgba(255, 255, 255, 0.15)",
    fallbackBorderColor: "rgba(255, 255, 255, 0.22)",
    reducedBackgroundColor: "rgba(255, 255, 255, 0.22)",
    reducedBorderColor: "rgba(255, 255, 255, 0.34)",
  },
  darkBar: {
    glassEffectStyle: "regular",
    colorScheme: "dark",
    tintColor: "rgba(11, 52, 39, 0.78)",
    defaultInteractive: false,
    fallbackBackgroundColor: "rgba(11, 52, 39, 0.92)",
    fallbackBorderColor: "rgba(255, 255, 255, 0.16)",
    reducedBackgroundColor: "#0B3427",
    reducedBorderColor: "rgba(255, 255, 255, 0.22)",
  },
  sheetButton: {
    glassEffectStyle: "regular",
    colorScheme: "light",
    tintColor: "rgba(243, 245, 243, 0.42)",
    defaultInteractive: true,
    fallbackBackgroundColor: "rgba(243, 245, 243, 0.88)",
    fallbackBorderColor: "rgba(15, 26, 23, 0.08)",
    reducedBackgroundColor: "#F3F5F3",
    reducedBorderColor: "#D2DBD6",
  },
};

export function getLiquidGlassRecipe(
  variant: LiquidGlassVariant,
): LiquidGlassRecipe {
  return LIQUID_GLASS_RECIPES[variant];
}
