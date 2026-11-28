import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  countText,
  dateText,
  durationText,
  groupDigits,
  normalizeSearchText,
  num,
  parseDate,
  periodToMonthly,
} from "../src/domain/formatters";

describe("formatters", () => {
  it("parses Norwegian and decimal formatted numbers cleanly", () => {
    assert.equal(num("12 500"), 12500);
    assert.equal(num("1\u00a0250,50"), 1250.5);
    assert.equal(num("kr 999.25"), 999.25);
    assert.equal(num("abc"), 0);
    assert.equal(num(""), 0);
  });

  it("groups digits and preserves decimal input up to 2 places", () => {
    assert.equal(groupDigits("12500").replace(/\s/g, " "), "12 500");
    assert.equal(groupDigits("12500,456").replace(/\s/g, " "), "12 500,45");
    assert.equal(groupDigits(",5"), "0,5");
    assert.equal(groupDigits(""), "");
  });

  it("converts monthly, quarterly, and annual amounts to monthly", () => {
    assert.equal(periodToMonthly(1200, "month"), 1200);
    assert.equal(periodToMonthly(1200, "quarter"), 400);
    assert.equal(periodToMonthly(1200, "year"), 100);
  });

  it("formats and parses valid calendar dates and rejects invalid ones", () => {
    const d = new Date(2026, 4, 17); // 17.05.2026
    const text = dateText(d);
    assert.equal(text, "17.05.2026");

    const parsed = parseDate("17.05.2026");
    if (!parsed) throw new Error("Expected parsed date");
    assert.equal(parsed.getFullYear(), 2026);
    assert.equal(parsed.getMonth(), 4);
    assert.equal(parsed.getDate(), 17);

    // Reject impossible dates like Feb 31
    assert.equal(parseDate("31.02.2026"), null);
    assert.equal(parseDate("not-a-date"), null);
  });

  it("formats durations and counts in Norwegian", () => {
    assert.equal(durationText(1), "1 måned");
    assert.equal(durationText(7), "7 måneder");
    assert.equal(durationText(12), "1 år");
    assert.equal(durationText(13), "1 år og 1 måned");
    assert.equal(durationText(26), "2 år og 2 måneder");

    assert.equal(countText(1, "avtale", "avtaler"), "1 avtale");
    assert.equal(countText(3, "avtale", "avtaler"), "3 avtaler");
  });

  it("normalizes Norwegian search text case-insensitively", () => {
    assert.equal(normalizeSearchText("  Strøm  "), "strøm");
    assert.equal(normalizeSearchText("Café"), "cafe");
  });
});
