import { useMemo } from "react";
import {
  useWindowDimensions,
  type ModalProps,
  type ViewStyle,
} from "react-native";
import {
  useSafeAreaInsets,
  type EdgeInsets,
} from "react-native-safe-area-context";
import {
  computeResponsiveLayout,
  type ResponsiveLayoutMetrics,
} from "../domain/layoutMetrics";

/**
 * Explicit supported orientations for every React Native `<Modal>` on iOS.
 * Without this, React Native's native modal host defaults to portrait-only,
 * which prevents modals from rotating/resizing properly on iPhone Duo's
 * unfolded inner display and landscape/book postures.
 */
export const MODAL_SUPPORTED_ORIENTATIONS: ModalProps["supportedOrientations"] = [
  "portrait",
  "portrait-upside-down",
  "landscape",
  "landscape-left",
  "landscape-right",
];

export interface ResponsiveLayoutState extends ResponsiveLayoutMetrics {
  insets: EdgeInsets;
  /** Asymmetric horizontal safe-area padding for modal roots (protects against Dynamic Island & iOS 27 vertical rails). */
  modalHorizontalInsets: ViewStyle;
  /** Style applied to standard bottom sheets so they center cleanly on expanded screens. */
  sheetContainerStyle: ViewStyle;
  /** Style applied to spacious bottom sheets (statistics, menu, import). */
  wideSheetContainerStyle: ViewStyle;
  /** Style applied to centered dialog root wrappers. */
  dialogRootStyle: ViewStyle;
  /** Style applied to centered dialog cards. */
  dialogCardStyle: ViewStyle;
}

export function useResponsiveLayout(): ResponsiveLayoutState {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  return useMemo(() => {
    const metrics = computeResponsiveLayout(width, height, insets);

    const modalHorizontalInsets: ViewStyle = {
      paddingLeft: insets.left,
      paddingRight: insets.right,
    };

    const sheetContainerStyle: ViewStyle = metrics.sheetMaxWidth
      ? {
          width: "100%",
          maxWidth: metrics.sheetMaxWidth,
          alignSelf: "center",
        }
      : {};

    const wideSheetContainerStyle: ViewStyle = metrics.wideSheetMaxWidth
      ? {
          width: "100%",
          maxWidth: metrics.wideSheetMaxWidth,
          alignSelf: "center",
        }
      : {};

    const dialogRootStyle: ViewStyle = {
      paddingLeft: Math.max(20, insets.left + 16),
      paddingRight: Math.max(20, insets.right + 16),
      paddingTop: Math.max(20, insets.top + 12),
      paddingBottom: Math.max(20, insets.bottom + 12),
    };

    const dialogCardStyle: ViewStyle = {
      maxWidth: metrics.dialogMaxWidth,
      maxHeight: metrics.isCompactHeight ? "90%" : "82%",
    };

    return {
      ...metrics,
      insets,
      modalHorizontalInsets,
      sheetContainerStyle,
      wideSheetContainerStyle,
      dialogRootStyle,
      dialogCardStyle,
    };
  }, [width, height, insets]);
}
