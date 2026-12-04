export interface ViewportInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ResponsiveLayoutMetrics {
  windowWidth: number;
  windowHeight: number;
  usableWidth: number;
  usableHeight: number;
  /** True on iPhone Duo unfolded inner display (~626–951pt) and similar regular-width windows. */
  isExpanded: boolean;
  /** True on iPhone Duo unfolded landscape / book orientation (~780pt+ wide & landscape). */
  isWideLandscape: boolean;
  /** True on shorter screens such as iPhone Duo closed outer display (~678pt) or unfolded landscape (~669pt). */
  isCompactHeight: boolean;
  /** True when width exceeds height. */
  isLandscape: boolean;
  /** Centered max-width for main scrollable content & header on expanded screens. */
  contentMaxWidth: number | undefined;
  /** Centered max-width for the floating bottom navigation bar on expanded screens. */
  navMaxWidth: number | undefined;
  /** Centered max-width for standard bottom sheets (forms, pickers, quick add). */
  sheetMaxWidth: number | undefined;
  /** Centered max-width for spacious bottom sheets (statistics, menu, import). */
  wideSheetMaxWidth: number | undefined;
  /** Centered max-width for centered dialog cards. */
  dialogMaxWidth: number;
  /** Horizontal page padding scaled for compact vs expanded layouts. */
  horizontalPadding: number;
  /** Gap between 2-column Bento cards (widened slightly on expanded displays to frame the center fold). */
  bentoGap: number;
  /** Height of the bottom NavBar (trimmer on compact-height postures to preserve content space). */
  navHeight: number;
}

export const EXPANDED_WIDTH_BREAKPOINT = 600;
export const WIDE_LANDSCAPE_WIDTH_BREAKPOINT = 780;
export const COMPACT_HEIGHT_BREAKPOINT = 720;

export function computeResponsiveLayout(
  windowWidth: number,
  windowHeight: number,
  insets: ViewportInsets = { top: 0, right: 0, bottom: 0, left: 0 },
): ResponsiveLayoutMetrics {
  const safeW = Number.isFinite(windowWidth) && windowWidth > 0 ? windowWidth : 390;
  const safeH = Number.isFinite(windowHeight) && windowHeight > 0 ? windowHeight : 844;
  const insetLeft = Math.max(0, insets.left || 0);
  const insetRight = Math.max(0, insets.right || 0);
  const insetTop = Math.max(0, insets.top || 0);
  const insetBottom = Math.max(0, insets.bottom || 0);

  const usableWidth = Math.max(280, safeW - insetLeft - insetRight);
  const usableHeight = Math.max(280, safeH - insetTop - insetBottom);

  const isLandscape = safeW > safeH;
  const isExpanded = usableWidth >= EXPANDED_WIDTH_BREAKPOINT;
  const isWideLandscape =
    isLandscape && usableWidth >= WIDE_LANDSCAPE_WIDTH_BREAKPOINT;
  const isCompactHeight = safeH < COMPACT_HEIGHT_BREAKPOINT;

  const contentMaxWidth = isWideLandscape
    ? 860
    : isExpanded
      ? 700
      : undefined;
  const navMaxWidth = isExpanded ? 540 : undefined;
  const sheetMaxWidth = isExpanded ? 620 : undefined;
  const wideSheetMaxWidth = isExpanded ? 700 : undefined;
  const dialogMaxWidth = isExpanded ? 480 : 430;
  const horizontalPadding = isExpanded ? 24 : 20;
  const bentoGap = isExpanded ? 18 : 14;
  const navHeight = isCompactHeight ? 60 : 68;

  return {
    windowWidth: safeW,
    windowHeight: safeH,
    usableWidth,
    usableHeight,
    isExpanded,
    isWideLandscape,
    isCompactHeight,
    isLandscape,
    contentMaxWidth,
    navMaxWidth,
    sheetMaxWidth,
    wideSheetMaxWidth,
    dialogMaxWidth,
    horizontalPadding,
    bentoGap,
    navHeight,
  };
}
