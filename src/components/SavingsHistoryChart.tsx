import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { BalanceSnapshot } from "../domain/types";
import { fmtPct, kr, parseDate } from "../domain/formatters";
import {
  computeBalanceTrend,
  sortBalanceHistory,
} from "../domain/savingsHistoryEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { applyBrandTypography } from "../theme/typography";

const shortAxisDate = (dateStr: string): string => {
  const parts = dateStr.split(".");
  if (parts.length === 3 && parts[2].length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2].slice(2)}`;
  }
  return dateStr;
};

const compactAmount = (val: number): string => {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) {
    const m = val / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1).replace(".", ",")}M`;
  }
  if (abs >= 10_000) {
    return `${Math.round(val / 1000)}k`;
  }
  if (abs >= 1_000) {
    const k = val / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1).replace(".", ",")}k`;
  }
  return String(Math.round(val));
};

export function SavingsHistoryChart({
  entries,
  share = 100,
  height = 116,
  title,
}: {
  entries: BalanceSnapshot[];
  share?: number;
  height?: number;
  title?: string;
}) {
  const { tr, locale } = useI18n();
  const [plotWidth, setPlotWidth] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const scaledEntries = useMemo(() => {
    const ratio = share / 100;
    return sortBalanceHistory(entries).map((e) => ({
      ...e,
      amount: Math.round(e.amount * ratio),
    }));
  }, [entries, share]);

  const trend = useMemo(
    () => computeBalanceTrend(scaledEntries),
    [scaledEntries],
  );

  if (scaledEntries.length === 0) return null;

  if (scaledEntries.length === 1) {
    const only = scaledEntries[0];
    return (
      <View style={styles.container}>
        <View style={styles.singleRow}>
          <Text style={styles.singleLabel}>
            {tr("Registrert beholdning", "Recorded balance")} · {only.date}
          </Text>
          <Text style={styles.singleAmount}>{kr(only.amount)}</Text>
        </View>
        <Text style={styles.singleHint}>
          {tr(
            "Oppdater beholdningen senere for å se utviklingen som graf.",
            "Update the balance later to see your progress as a chart.",
          )}
        </Text>
      </View>
    );
  }

  const activeIdx =
    selectedIndex !== null &&
    selectedIndex >= 0 &&
    selectedIndex < scaledEntries.length
      ? selectedIndex
      : scaledEntries.length - 1;
  const activePoint = scaledEntries[activeIdx];
  const prevPoint = activeIdx > 0 ? scaledEntries[activeIdx - 1] : null;
  const stepDelta = prevPoint ? activePoint.amount - prevPoint.amount : null;

  const padTop = 14;
  const padBottom = 14;
  const padX = 12;
  const innerHeight = Math.max(40, height - padTop - padBottom);
  const innerWidth = Math.max(1, plotWidth - padX * 2);

  const rawMin = trend ? trend.min : 0;
  const rawMax = trend ? trend.max : 1;
  const span = rawMax - rawMin;
  // Add gentle vertical headroom when values are flat or close
  const yMin = span === 0 ? Math.max(0, rawMin * 0.85) : Math.max(0, rawMin - span * 0.12);
  const yMax = span === 0 ? Math.max(1, rawMax * 1.15) : rawMax + span * 0.12;
  const yRange = Math.max(1, yMax - yMin);
  const yMid = Math.round((yMin + yMax) / 2);

  const timestamps = scaledEntries.map((e) => parseDate(e.date)?.getTime() ?? 0);
  const tMin = timestamps[0];
  const tMax = timestamps[timestamps.length - 1];
  const tRange = tMax - tMin;

  const coords = scaledEntries.map((pt, idx) => {
    const xRatio =
      tRange > 0
        ? (timestamps[idx] - tMin) / tRange
        : idx / Math.max(1, scaledEntries.length - 1);
    const yRatio = (pt.amount - yMin) / yRange;
    return {
      x: padX + xRatio * innerWidth,
      y: padTop + (1 - yRatio) * innerHeight,
      entry: pt,
      idx,
    };
  });

  const deltaPositive = (trend?.delta ?? 0) >= 0;
  const deltaPrefix = deltaPositive ? "+" : "";

  return (
    <View style={styles.container}>
      {title ? <Text style={styles.title}>{title}</Text> : null}

      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.selectedDate} numberOfLines={1}>
            {activePoint.date}
            {stepDelta !== null
              ? ` · ${stepDelta >= 0 ? "+" : ""}${kr(stepDelta)}`
              : ""}
          </Text>
          <Text style={styles.selectedAmount}>{kr(activePoint.amount)}</Text>
        </View>
        {trend ? (
          <View
            style={[
              styles.trendPill,
              !deltaPositive && styles.trendPillNeg,
            ]}
          >
            <Text
              style={[
                styles.trendText,
                !deltaPositive && styles.trendTextNeg,
              ]}
            >
              {deltaPrefix}
              {kr(trend.delta)}
              {trend.deltaPct !== null
                ? ` (${deltaPrefix}${fmtPct(trend.deltaPct, locale)})`
                : ""}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.chartRow}>
        <View style={[styles.yAxis, { height }]}>
          <Text style={styles.axisLabel}>{compactAmount(yMax)}</Text>
          <Text style={styles.axisLabel}>{compactAmount(yMid)}</Text>
          <Text style={styles.axisLabel}>{compactAmount(yMin)}</Text>
        </View>

        <View
          style={[styles.plotArea, { height }]}
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0 && w !== plotWidth) setPlotWidth(w);
          }}
        >
          {/* Horizontal reference gridlines */}
          <View style={[styles.gridLine, { top: padTop }]} />
          <View style={[styles.gridLine, { top: padTop + innerHeight / 2 }]} />
          <View style={[styles.gridLine, { top: padTop + innerHeight }]} />

          {plotWidth > 0 ? (
            <>
              {/* Subtle vertical guide for active point */}
              {coords[activeIdx] ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.activeGuide,
                    {
                      left: coords[activeIdx].x - 1,
                      top: coords[activeIdx].y,
                      height: Math.max(
                        0,
                        padTop + innerHeight - coords[activeIdx].y,
                      ),
                    },
                  ]}
                />
              ) : null}

              {/* Connecting line segments */}
              {coords.slice(0, -1).map((from, i) => {
                const to = coords[i + 1];
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                const length = Math.hypot(dx, dy);
                if (length < 0.5) return null;
                const angle = Math.atan2(dy, dx);
                const midX = (from.x + to.x) / 2;
                const midY = (from.y + to.y) / 2;
                return (
                  <View
                    key={`seg-${from.entry.id}-${to.entry.id}`}
                    pointerEvents="none"
                    style={[
                      styles.segment,
                      {
                        width: length,
                        left: midX - length / 2,
                        top: midY - 1.25,
                        transform: [{ rotate: `${angle}rad` }],
                      },
                    ]}
                  />
                );
              })}

              {/* Interactive data point dots */}
              {coords.map((pt) => {
                const isSelected = pt.idx === activeIdx;
                return (
                  <Pressable
                    key={pt.entry.id}
                    onPress={() => setSelectedIndex(pt.idx)}
                    accessibilityRole="button"
                    accessibilityLabel={`${pt.entry.date}: ${kr(pt.entry.amount)}`}
                    style={[
                      styles.dotTouch,
                      { left: pt.x - 15, top: pt.y - 15 },
                    ]}
                  >
                    {isSelected ? <View style={styles.dotHalo} /> : null}
                    <View
                      style={[
                        styles.dot,
                        isSelected && styles.dotSelected,
                      ]}
                    />
                  </Pressable>
                );
              })}
            </>
          ) : null}
        </View>
      </View>

      <View style={styles.xAxis}>
        <Text style={styles.axisLabel}>
          {shortAxisDate(scaledEntries[0].date)}
        </Text>
        {scaledEntries.length >= 3 ? (
          <Text style={styles.axisLabel}>
            {shortAxisDate(
              scaledEntries[Math.floor(scaledEntries.length / 2)].date,
            )}
          </Text>
        ) : null}
        <Text style={styles.axisLabel}>
          {shortAxisDate(scaledEntries[scaledEntries.length - 1].date)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create(applyBrandTypography({
  container: {
    marginTop: 12,
    padding: 13,
    borderRadius: 16,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.cardHairline,
  },
  title: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.1,
    color: C.muted,
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6,
  },
  selectedDate: {
    fontSize: 11.5,
    fontWeight: "600",
    color: C.sub,
  },
  selectedAmount: {
    fontSize: 16,
    fontWeight: "900",
    color: C.ink,
    marginTop: 1,
  },
  trendPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: C.pale,
  },
  trendPillNeg: {
    backgroundColor: C.redPale,
  },
  trendText: {
    fontSize: 11.5,
    fontWeight: "800",
    color: C.green,
  },
  trendTextNeg: {
    color: C.red,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  yAxis: {
    width: 38,
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingRight: 6,
    alignItems: "flex-end",
  },
  plotArea: {
    flex: 1,
    position: "relative",
  },
  gridLine: {
    position: "absolute",
    left: 4,
    right: 4,
    height: 1,
    backgroundColor: C.cardHairline,
  },
  activeGuide: {
    position: "absolute",
    width: 2,
    backgroundColor: "rgba(12, 98, 78, 0.16)",
    borderRadius: 1,
  },
  segment: {
    position: "absolute",
    height: 2.5,
    backgroundColor: C.green,
    borderRadius: 2,
  },
  dotTouch: {
    position: "absolute",
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  dotHalo: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(12, 98, 78, 0.16)",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.white,
    borderWidth: 2,
    borderColor: C.green,
  },
  dotSelected: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.green,
    borderColor: C.white,
    borderWidth: 2,
  },
  xAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingLeft: 42,
    paddingRight: 4,
    marginTop: 2,
  },
  axisLabel: {
    fontSize: 10.5,
    fontWeight: "600",
    color: C.muted,
  },
  singleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  singleLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: C.sub,
  },
  singleAmount: {
    fontSize: 14,
    fontWeight: "800",
    color: C.ink,
  },
  singleHint: {
    fontSize: 11.5,
    color: C.muted,
    marginTop: 4,
    lineHeight: 16,
  },
}));
