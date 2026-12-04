import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getLiquidGlassRecipe,
  resolveLiquidGlassMode,
  type LiquidGlassVariant,
} from "../src/theme/liquidGlassConfig";

describe("Liquid Glass mode resolution", () => {
  it("selects native mode on iOS when module and APIs are available", () => {
    assert.equal(
      resolveLiquidGlassMode({
        platformOS: "ios",
        hasNativeModule: true,
        isLiquidGlassAvailable: true,
        isGlassEffectAPIAvailable: true,
        reduceTransparency: false,
      }),
      "native",
    );
  });

  it("prioritizes reduced-transparency accessibility setting even on iOS 26", () => {
    assert.equal(
      resolveLiquidGlassMode({
        platformOS: "ios",
        hasNativeModule: true,
        isLiquidGlassAvailable: true,
        isGlassEffectAPIAvailable: true,
        reduceTransparency: true,
      }),
      "reduced-transparency",
    );
  });

  it("falls back safely when native module is missing (older OTA binary)", () => {
    assert.equal(
      resolveLiquidGlassMode({
        platformOS: "ios",
        hasNativeModule: false,
        isLiquidGlassAvailable: false,
        isGlassEffectAPIAvailable: false,
        reduceTransparency: false,
      }),
      "fallback",
    );
  });

  it("falls back on iOS < 26 or beta builds lacking UIGlassEffect", () => {
    assert.equal(
      resolveLiquidGlassMode({
        platformOS: "ios",
        hasNativeModule: true,
        isLiquidGlassAvailable: true,
        isGlassEffectAPIAvailable: false,
        reduceTransparency: false,
      }),
      "fallback",
    );
  });

  it("falls back on Android and web", () => {
    for (const platformOS of ["android", "web"]) {
      assert.equal(
        resolveLiquidGlassMode({
          platformOS,
          hasNativeModule: true,
          isLiquidGlassAvailable: true,
          isGlassEffectAPIAvailable: true,
          reduceTransparency: false,
        }),
        "fallback",
      );
    }
  });
});

describe("Liquid Glass recipes", () => {
  const variants: LiquidGlassVariant[] = [
    "nav",
    "control",
    "controlError",
    "pill",
    "heroAction",
    "darkBar",
    "sheetButton",
  ];

  it("provides valid native, fallback and reduced-transparency tokens for every variant", () => {
    for (const variant of variants) {
      const recipe = getLiquidGlassRecipe(variant);
      assert.ok(
        ["regular", "clear", "none"].includes(recipe.glassEffectStyle),
        `invalid style for ${variant}`,
      );
      assert.ok(recipe.tintColor.length > 0);
      assert.ok(recipe.fallbackBackgroundColor.length > 0);
      assert.ok(recipe.reducedBackgroundColor.length > 0);
    }
  });

  it("uses clear dark-scheme interactive glass on hero actions and dark-scheme regular glass on dark bars", () => {
    const hero = getLiquidGlassRecipe("heroAction");
    assert.equal(hero.glassEffectStyle, "clear");
    assert.equal(hero.colorScheme, "dark");
    assert.equal(hero.defaultInteractive, true);

    const bar = getLiquidGlassRecipe("darkBar");
    assert.equal(bar.glassEffectStyle, "regular");
    assert.equal(bar.colorScheme, "dark");
  });
});
