import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  countText,
  dateText,
  durationText,
  editGroupedDigits,
  formatMonthLabel,
  groupDigits,
  monthKeyFromDateText,
  NORWEGIAN_MONTHS_SHORT,
  normalizeSearchText,
  num,
  parseDate,
  periodToMonthly,
  shiftMonthKey,
  toMonthKey,
} from "../src/domain/formatters";

describe("formatters", () => {
  it("parses Norwegian and decimal formatted numbers cleanly", () => {
    assert.equal(num("12 500"), 12500);
    assert.equal(num("1\u00a0250,50"), 1250.5);
    assert.equal(num("1,200.50"), 1200.5);
    assert.equal(num("1.200,50"), 1200.5);
    assert.equal(num("kr 999.25"), 999.25);
    assert.equal(num("abc"), 0);
    assert.equal(num(""), 0);
  });

  it("groups digits and preserves decimal input up to 2 places", () => {
    assert.equal(groupDigits("12500").replace(/\s/g, " "), "12 500");
    assert.equal(groupDigits("12500,456").replace(/\s/g, " "), "12 500,45");
    assert.equal(groupDigits("1,200.50").replace(/\s/g, " "), "1 200,50");
    assert.equal(groupDigits("1.200,50").replace(/\s/g, " "), "1 200,50");
    assert.equal(groupDigits(",5"), "0,5");
    assert.equal(groupDigits(""), "");
  });

  it("deletes preceding digit when backspacing a thousands separator space and preserves mid-string cursor", () => {
    const start = groupDigits("409000"); // "409\u00a0000"
    // Backspace immediately after space ("409 |000" -> native gives "409000")
    const afterSpaceBackspace = editGroupedDigits(start, "409000", {
      start: 4,
      end: 4,
    });
    assert.equal(afterSpaceBackspace.text.replace(/\s/g, " "), "40 000");
    assert.equal(afterSpaceBackspace.cursor, 2);

    // Works even without selection hint
    const noHint = editGroupedDigits(start, "409000");
    assert.equal(noHint.text.replace(/\s/g, " "), "40 000");
    assert.equal(noHint.cursor, 2);

    // Subsequent backspace deletes '0' -> "4 000" with cursor after '4'
    const secondBackspace = editGroupedDigits(
      afterSpaceBackspace.text,
      afterSpaceBackspace.text.slice(0, 1) + afterSpaceBackspace.text.slice(2),
      { start: 2, end: 2 },
    );
    assert.equal(secondBackspace.text.replace(/\s/g, " "), "4 000");
    assert.equal(secondBackspace.cursor, 1);

    // Mid-string insertion that triggers regrouping ("40|0 000" + '5' -> "4 05|0 000")
    const base = groupDigits("400000");
    const inserted = editGroupedDigits(
      base,
      base.slice(0, 2) + "5" + base.slice(2),
      { start: 2, end: 2 },
    );
    assert.equal(inserted.text.replace(/\s/g, " "), "4 050 000");
    assert.equal(inserted.cursor, 4);

    // Typing at end keeps cursor at end across thousands boundaries (e.g. 675000 -> "675 000|")
    let value = "";
    let sel = { start: 0, end: 0 };
    for (const digit of ["6", "7", "5", "0", "0", "0", "0"]) {
      const nextRaw = value + digit;
      const res = editGroupedDigits(value, nextRaw, sel);
      assert.equal(res.cursor, res.text.length);
      value = res.text;
      sel = { start: res.cursor, end: res.cursor };
    }
    assert.equal(value.replace(/\s/g, " "), "6 750 000");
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

  it("normalizes Norwegian search text case-insensitively with ø/æ ASCII folding", () => {
    assert.equal(normalizeSearchText("  Strøm  "), "strom");
    assert.equal(normalizeSearchText("Klær"), "klaer");
    assert.equal(normalizeSearchText("Lønn"), "lonn");
    assert.equal(normalizeSearchText("Café"), "cafe");
  });

  it("handles month keys, shifting across year boundaries, and labels", () => {
    assert.equal(toMonthKey(new Date(2026, 10, 28)), "2026-11");
    assert.equal(monthKeyFromDateText("28.11.2026"), "2026-11");
    assert.equal(shiftMonthKey("2026-12", 1), "2027-01");
    assert.equal(shiftMonthKey("2026-01", -1), "2025-12");
    assert.equal(formatMonthLabel("2026-11"), "November 2026");
    assert.equal(periodToMonthly(3400, "once"), 3400);
    assert.equal(NORWEGIAN_MONTHS_SHORT.length, 12);
    assert.equal(NORWEGIAN_MONTHS_SHORT[0], "Jan");
    assert.equal(NORWEGIAN_MONTHS_SHORT[11], "Des");
  });
});
