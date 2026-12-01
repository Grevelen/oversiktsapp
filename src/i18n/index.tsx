import { createContext, useContext, type ReactNode } from "react";
import type {
  AppLocale,
  BudgetType,
  CurrencyCode,
  GoalCategory,
  SortMode,
  Tab,
} from "../domain/types";
import {
  translateCategory,
  translateGoalCategory,
  translateSortOption,
  translateTab,
  trText,
} from "./translations";

export type I18nContextValue = {
  locale: AppLocale;
  currency: CurrencyCode;
  budgetType: BudgetType;
  isEn: boolean;
  isBusiness: boolean;
  tr: (nb: string, en: string) => string;
  trTab: (tab: Tab) => string;
  trCat: (value: string) => string;
  trGoalCat: (category: GoalCategory) => string;
  trSort: (mode: SortMode, kind?: "cost" | "amount") => string;
};

const defaultCtx: I18nContextValue = {
  locale: "nb",
  currency: "NOK",
  budgetType: "personal",
  isEn: false,
  isBusiness: false,
  tr: (nb) => nb,
  trTab: (tab) => tab,
  trCat: (value) => value,
  trGoalCat: (cat) => cat,
  trSort: (mode, kind) => translateSortOption(mode, "nb", kind),
};

const I18nContext = createContext<I18nContextValue>(defaultCtx);

export function I18nProvider({
  locale,
  currency,
  budgetType = "personal",
  children,
}: {
  locale: AppLocale;
  currency: CurrencyCode;
  budgetType?: BudgetType;
  children: ReactNode;
}) {
  const resolvedType: BudgetType =
    budgetType === "business" ? "business" : "personal";
  const value: I18nContextValue = {
    locale,
    currency,
    budgetType: resolvedType,
    isEn: locale === "en",
    isBusiness: resolvedType === "business",
    tr: (nb, en) => trText(locale, nb, en),
    trTab: (tab) => translateTab(tab, locale),
    trCat: (v) => translateCategory(v, locale),
    trGoalCat: (c) => translateGoalCategory(c, locale, resolvedType),
    trSort: (mode, kind = "cost") =>
      translateSortOption(mode, locale, kind, resolvedType),
  };

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
