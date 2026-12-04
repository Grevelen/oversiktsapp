import test from "node:test";
import assert from "node:assert/strict";
import { computeResponsiveLayout } from "../src/domain/layoutMetrics";

test("standard iPhone portrait uses compact full-width layout", () => {
  const m = computeResponsiveLayout(393, 852, {
    top: 59,
    right: 0,
    bottom: 34,
    left: 0,
  });

  assert.equal(m.isExpanded, false);
  assert.equal(m.isWideLandscape, false);
  assert.equal(m.isCompactHeight, false);
  assert.equal(m.isLandscape, false);
  assert.equal(m.contentMaxWidth, undefined);
  assert.equal(m.navMaxWidth, undefined);
  assert.equal(m.sheetMaxWidth, undefined);
  assert.equal(m.dialogMaxWidth, 430);
  assert.equal(m.horizontalPadding, 20);
  assert.equal(m.bentoGap, 14);
  assert.equal(m.navHeight, 68);
});

test("iPhone Duo closed outer display (~466x678pt) triggers compact-height optimizations", () => {
  const m = computeResponsiveLayout(466, 678, {
    top: 54,
    right: 0,
    bottom: 24,
    left: 0,
  });

  assert.equal(m.isExpanded, false);
  assert.equal(m.isWideLandscape, false);
  assert.equal(m.isCompactHeight, true);
  assert.equal(m.contentMaxWidth, undefined);
  assert.equal(m.navHeight, 60);
});

test("iPhone Duo unfolded inner display portrait (~669x951pt) enables expanded centered layout", () => {
  const m = computeResponsiveLayout(669, 951, {
    top: 54,
    right: 0,
    bottom: 24,
    left: 0,
  });

  assert.equal(m.isExpanded, true);
  assert.equal(m.isWideLandscape, false);
  assert.equal(m.isCompactHeight, false);
  assert.equal(m.contentMaxWidth, 700);
  assert.equal(m.navMaxWidth, 540);
  assert.equal(m.sheetMaxWidth, 620);
  assert.equal(m.wideSheetMaxWidth, 700);
  assert.equal(m.dialogMaxWidth, 480);
  assert.equal(m.horizontalPadding, 24);
  assert.equal(m.bentoGap, 18);
  assert.equal(m.navHeight, 68);
});

test("iPhone Duo unfolded inner display landscape (~951x669pt) respects asymmetric side-rail insets", () => {
  const m = computeResponsiveLayout(951, 669, {
    top: 20,
    right: 0,
    bottom: 20,
    left: 64,
  });

  assert.equal(m.usableWidth, 887);
  assert.equal(m.usableHeight, 629);
  assert.equal(m.isExpanded, true);
  assert.equal(m.isWideLandscape, true);
  assert.equal(m.isCompactHeight, true);
  assert.equal(m.isLandscape, true);
  assert.equal(m.contentMaxWidth, 860);
  assert.equal(m.navMaxWidth, 540);
  assert.equal(m.sheetMaxWidth, 620);
  assert.equal(m.wideSheetMaxWidth, 700);
  assert.equal(m.bentoGap, 18);
  assert.equal(m.navHeight, 60);
});

test("iPhone Duo narrow Split View window falls back cleanly to compact width", () => {
  const m = computeResponsiveLayout(340, 890, {
    top: 24,
    right: 0,
    bottom: 24,
    left: 0,
  });

  assert.equal(m.isExpanded, false);
  assert.equal(m.isWideLandscape, false);
  assert.equal(m.contentMaxWidth, undefined);
  assert.equal(m.sheetMaxWidth, undefined);
});
