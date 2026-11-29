import { useState, type RefObject } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import type { Period } from "../../domain/types";
import {
  CURRENCY_OPTIONS,
  groupDigits,
  kr,
  num,
  periodToMonthly,
} from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export type AmountPeriodOption = readonly [Period, string];

export function AmountHeroField({
  label,
  value,
  onChangeText,
  period,
  periodOptions,
  onSelectPeriod,
  inputRef,
  onFocus,
  autoFocus,
  placeholder,
  subtext,
  unitOverride,
}: {
  label: string;
  value: string;
  onChangeText: (next: string) => void;
  period?: Period;
  periodOptions?: readonly AmountPeriodOption[];
  onSelectPeriod?: (next: Period) => void;
  inputRef?: RefObject<TextInputInstance | null>;
  onFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  autoFocus?: boolean;
  placeholder?: string;
  subtext?: string;
  unitOverride?: string;
}) {
  const { currency, locale, tr } = useI18n();
  const [focused, setFocused] = useState(false);

  const currencyMeta = CURRENCY_OPTIONS.find((opt) => opt.code === currency);
  const symbol = currencyMeta?.symbol || currency;
  const isPrefixSymbol =
    !unitOverride && locale === "en" && currencyMeta?.position === "prefix";

  const periodSuffix =
    period === "once"
      ? ""
      : period === "year"
        ? `/ ${tr("år", "yr")}`
        : period === "quarter"
          ? `/ ${tr("kv.", "qtr")}`
          : `/ ${tr("mnd", "mo")}`;

  const unitSuffix =
    unitOverride ??
    (isPrefixSymbol
      ? periodSuffix
      : periodSuffix
        ? `${symbol} ${periodSuffix}`
        : symbol);

  const parsed = num(value);
  const monthlyPreview =
    parsed > 0 && (period === "year" || period === "quarter")
      ? Math.round(periodToMonthly(parsed, period))
      : 0;

  return (
    <View style={[S.amountHeroCard, focused && S.amountHeroCardFocused]}>
      <View style={S.amountHeroTop}>
        <Text style={S.amountHeroLabel}>{label.toUpperCase()}</Text>
        {monthlyPreview > 0 ? (
          <View style={S.amountHeroBadge}>
            <Text style={S.amountHeroBadgeText}>
              = {kr(monthlyPreview)}/{tr("mnd", "mo")}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={S.amountHeroInputRow}>
        {isPrefixSymbol ? (
          <Text style={[S.amountHeroUnit, { marginRight: 4 }]}>{symbol}</Text>
        ) : null}
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={(v) => onChangeText(groupDigits(v))}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={() => setFocused(false)}
          placeholder={placeholder ?? "0"}
          placeholderTextColor={C.line}
          keyboardType="decimal-pad"
          returnKeyType="done"
          autoFocus={autoFocus}
          style={S.amountHeroInput}
        />
        {unitSuffix ? (
          <Text style={S.amountHeroUnit}>{unitSuffix}</Text>
        ) : null}
      </View>

      {subtext ? <Text style={S.amountHeroSubtext}>{subtext}</Text> : null}

      {periodOptions && periodOptions.length > 0 && onSelectPeriod ? (
        <View style={S.amountHeroPeriodRow}>
          {periodOptions.map(([key, text]) => {
            const active = period === key;
            return (
              <Pressable
                key={key}
                onPress={() => onSelectPeriod(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  S.amountHeroPeriodPill,
                  active && S.amountHeroPeriodPillOn,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    S.amountHeroPeriodText,
                    active && S.amountHeroPeriodTextOn,
                  ]}
                >
                  {text}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
