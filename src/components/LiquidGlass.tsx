import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { requireOptionalNativeModule } from "expo";
import { Ionicons } from "@expo/vector-icons";
import type { GlassContainerProps, GlassViewProps } from "expo-glass-effect";
import { C } from "../theme/colors";
import {
  getLiquidGlassRecipe,
  resolveLiquidGlassMode,
  type LiquidGlassColorScheme,
  type LiquidGlassMode,
  type LiquidGlassStyle,
  type LiquidGlassVariant,
} from "../theme/liquidGlassConfig";

type ExpoGlassNativeModule = {
  isLiquidGlassAvailable?: boolean;
  isGlassEffectAPIAvailable?: boolean;
};

type LoadedGlassComponents = {
  available: boolean;
  GlassView: ComponentType<GlassViewProps> | null;
  GlassContainer: ComponentType<GlassContainerProps> | null;
};

let cachedNativeSupport: LoadedGlassComponents | null = null;

/**
 * Safely probes whether the ExpoGlassEffect native module is compiled into the
 * running binary AND supported on this iOS runtime (iOS 26+).
 *
 * Uses `requireOptionalNativeModule` before touching `expo-glass-effect` so
 * OTA JS updates delivered to older TestFlight binaries never throw.
 */
function loadNativeGlassComponents(): LoadedGlassComponents {
  if (cachedNativeSupport !== null) {
    return cachedNativeSupport;
  }

  if (Platform.OS !== "ios") {
    cachedNativeSupport = {
      available: false,
      GlassView: null,
      GlassContainer: null,
    };
    return cachedNativeSupport;
  }

  try {
    const nativeMod =
      requireOptionalNativeModule<ExpoGlassNativeModule>("ExpoGlassEffect");

    const mode = resolveLiquidGlassMode({
      platformOS: Platform.OS,
      hasNativeModule: Boolean(nativeMod),
      isLiquidGlassAvailable: Boolean(nativeMod?.isLiquidGlassAvailable),
      isGlassEffectAPIAvailable: Boolean(nativeMod?.isGlassEffectAPIAvailable),
      reduceTransparency: false,
    });

    if (mode !== "native") {
      cachedNativeSupport = {
        available: false,
        GlassView: null,
        GlassContainer: null,
      };
      return cachedNativeSupport;
    }

    // Only require `expo-glass-effect` once we know the native module exists,
    // because its module-level `requireNativeView` assumes the binary has it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const pkg = require("expo-glass-effect") as {
      GlassView?: ComponentType<GlassViewProps>;
      GlassContainer?: ComponentType<GlassContainerProps>;
    };

    if (pkg.GlassView && pkg.GlassContainer) {
      cachedNativeSupport = {
        available: true,
        GlassView: pkg.GlassView,
        GlassContainer: pkg.GlassContainer,
      };
      return cachedNativeSupport;
    }
  } catch {
    // Graceful fallback on unsupported runtimes or older binaries
  }

  cachedNativeSupport = {
    available: false,
    GlassView: null,
    GlassContainer: null,
  };
  return cachedNativeSupport;
}

export function isNativeLiquidGlassSupported(): boolean {
  return loadNativeGlassComponents().available;
}

export function useLiquidGlassMode(): LiquidGlassMode {
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let active = true;

    AccessibilityInfo.isReduceTransparencyEnabled?.()
      .then((enabled) => {
        if (active) setReduceTransparency(Boolean(enabled));
      })
      .catch(() => {});

    const subscription = AccessibilityInfo.addEventListener?.(
      "reduceTransparencyChanged",
      (enabled) => {
        setReduceTransparency(Boolean(enabled));
      },
    );

    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, []);

  const native = loadNativeGlassComponents();
  return resolveLiquidGlassMode({
    platformOS: Platform.OS,
    hasNativeModule: native.available,
    isLiquidGlassAvailable: native.available,
    isGlassEffectAPIAvailable: native.available,
    reduceTransparency,
  });
}

export type LiquidGlassViewProps = ViewProps & {
  variant?: LiquidGlassVariant;
  glassEffectStyle?: LiquidGlassStyle;
  colorScheme?: LiquidGlassColorScheme;
  tintColor?: string;
  interactive?: boolean;
  children?: ReactNode;
};

/**
 * Renders native iOS 26 Liquid Glass (`UIGlassEffect` via `expo-glass-effect`)
 * when supported, and falls back gracefully to a frosted Nordisk kalk surface
 * (or high-contrast solid surface when Reduce Transparency is enabled).
 */
export function LiquidGlassView({
  variant = "control",
  glassEffectStyle,
  colorScheme,
  tintColor,
  interactive,
  style,
  children,
  ...rest
}: LiquidGlassViewProps) {
  const mode = useLiquidGlassMode();
  const recipe = getLiquidGlassRecipe(variant);
  const native = loadNativeGlassComponents();

  if (mode === "native" && native.GlassView) {
    const NativeGlassView = native.GlassView;
    // Strip opaque background/border overrides on the glass container itself so
    // iOS 26 UIGlassEffect renders its authentic optical rim & refraction.
    return (
      <NativeGlassView
        {...rest}
        glassEffectStyle={glassEffectStyle ?? recipe.glassEffectStyle}
        colorScheme={colorScheme ?? recipe.colorScheme}
        tintColor={tintColor ?? recipe.tintColor}
        isInteractive={interactive ?? recipe.defaultInteractive}
        style={[style, glassStyles.nativeReset]}
      >
        {children}
      </NativeGlassView>
    );
  }

  const fallbackStyle: ViewStyle =
    mode === "reduced-transparency"
      ? {
          backgroundColor: recipe.reducedBackgroundColor,
          borderWidth: 1,
          borderColor: recipe.reducedBorderColor,
        }
      : {
          backgroundColor: recipe.fallbackBackgroundColor,
          borderWidth: 1,
          borderColor: recipe.fallbackBorderColor,
        };

  return (
    <View {...rest} style={[fallbackStyle, style]}>
      {children}
    </View>
  );
}

export type LiquidGlassGroupProps = ViewProps & {
  /** Distance (pt) at which adjacent native Liquid Glass elements merge. */
  spacing?: number;
  children?: ReactNode;
};

/**
 * Wraps sibling LiquidGlassView controls in iOS 26 `GlassContainer` so nearby
 * glass pills/buttons organically refract and merge with each other.
 */
export function LiquidGlassGroup({
  spacing = 8,
  style,
  children,
  ...rest
}: LiquidGlassGroupProps) {
  const mode = useLiquidGlassMode();
  const native = loadNativeGlassComponents();

  if (mode === "native" && native.GlassContainer) {
    const NativeGlassContainer = native.GlassContainer;
    return (
      <NativeGlassContainer {...rest} spacing={spacing} style={style}>
        {children}
      </NativeGlassContainer>
    );
  }

  return (
    <View {...rest} style={style}>
      {children}
    </View>
  );
}

export function GlassCloseButton({
  onPress,
  accessibilityLabel,
  style,
  iconColor = C.ink,
  iconSize = 21,
  ...rest
}: Omit<PressableProps, "children" | "style"> & {
  onPress: () => void;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  iconColor?: string;
  iconSize?: number;
}) {
  return (
    <Pressable
      {...rest}
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [pressed && glassStyles.pressed]}
    >
      <LiquidGlassView
        variant="sheetButton"
        interactive
        style={[glassStyles.closeCircle, style]}
      >
        <Ionicons name="close" size={iconSize} color={iconColor} />
      </LiquidGlassView>
    </Pressable>
  );
}

const glassStyles = StyleSheet.create({
  nativeReset: {
    backgroundColor: "transparent",
    borderWidth: 0,
  },
  closeCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },
  pressed: {
    opacity: 0.74,
    transform: [{ scale: 0.96 }],
  },
});
