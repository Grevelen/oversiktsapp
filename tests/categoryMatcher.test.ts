import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CUSTOM_CATEGORY_GROUP,
  addCustomCategory,
  getExpenseGroups,
  getIncomeGroups,
  getInsuranceTypes,
  getSubscriptionGroups,
  isPlaceholderCategory,
  matchCategoryInput,
  normalizeCustomCategories,
} from "../src/domain/categoryMatcher";

describe("categoryMatcher", () => {
  it("matches built-in categories case-insensitively and with diacritic/whitespace tolerance", () => {
    const inc = matchCategoryInput("income", "  barnetrygd ");
    assert.equal(inc.status, "matched");
    if (inc.status === "matched") {
      assert.equal(inc.match.group, "Familie og studier");
      assert.equal(inc.match.label, "Barnetrygd");
      assert.equal(inc.match.isCustom, false);
    }

    const aap = matchCategoryInput("income", "AAP / arbeidsavklaring");
    assert.equal(aap.status, "matched");
    if (aap.status === "matched") {
      assert.equal(aap.match.group, "Trygd og pensjon");
      assert.equal(aap.match.label, "AAP / arbeidsavklaring");
    }

    const exp = matchCategoryInput("expense", "boliglan");
    assert.equal(exp.status, "matched");
    if (exp.status === "matched") {
      assert.equal(exp.match.group, "Gjeld");
      assert.equal(exp.match.label, "Boliglån");
    }

    const sub = matchCategoryInput("subscription", "SPOTIFY");
    assert.equal(sub.status, "matched");
    if (sub.status === "matched") {
      assert.equal(sub.match.group, "Lyd og musikk");
      assert.equal(sub.match.label, "Spotify");
    }

    const ins = matchCategoryInput("insurance", "bilforsikring");
    assert.equal(ins.status, "matched");
    if (ins.status === "matched") {
      assert.equal(ins.match.label, "Bilforsikring");
    }

    // Norwegian ø/æ ASCII folding and English label matching
    const lonn = matchCategoryInput("income", "lonn");
    assert.equal(lonn.status, "matched");
    if (lonn.status === "matched") {
      assert.equal(lonn.match.label, "Lønn");
    }

    const salary = matchCategoryInput("income", "Salary");
    assert.equal(salary.status, "matched");
    if (salary.status === "matched") {
      assert.equal(salary.match.group, "Arbeid");
      assert.equal(salary.match.label, "Lønn");
    }

    const mortgage = matchCategoryInput("expense", "Mortgage");
    assert.equal(mortgage.status, "matched");
    if (mortgage.status === "matched") {
      assert.equal(mortgage.match.group, "Gjeld");
      assert.equal(mortgage.match.label, "Boliglån");
    }

    const petIns = matchCategoryInput("expense", "Dyreforsikring");
    assert.equal(petIns.status, "matched");
    if (petIns.status === "matched") {
      assert.equal(petIns.match.group, "Forsikringer");
      assert.equal(petIns.match.label, "Dyreforsikring");
    }
  });

  it("matches nested subscription services inside ExpenseForm", () => {
    const expSub = matchCategoryInput("expense", "spotify");
    assert.equal(expSub.status, "matched");
    if (expSub.status === "matched") {
      assert.equal(expSub.match.group, "Abonnement");
      assert.equal(expSub.match.subGroup, "Lyd og musikk");
      assert.equal(expSub.match.label, "Spotify");
    }
  });

  it("disambiguates duplicate labels using preferredGroup / preferredSubGroup", () => {
    const mobil = matchCategoryInput("subscription", "Telenor", undefined, {
      preferredGroup: "Mobil",
    });
    const internet = matchCategoryInput(
      "subscription",
      "Telenor bredbånd",
      undefined,
      {
        preferredGroup: "Internett",
      },
    );
    assert.equal(mobil.status, "matched");
    assert.equal(internet.status, "matched");
    if (mobil.status === "matched" && internet.status === "matched") {
      assert.equal(mobil.match.group, "Mobil");
      assert.equal(internet.match.group, "Internett");
    }

    const expCloud = matchCategoryInput("expense", "Google One", undefined, {
      preferredGroup: "Abonnement",
      preferredSubGroup: "Sky, KI og apper",
    });
    assert.equal(expCloud.status, "matched");
    if (expCloud.status === "matched") {
      assert.equal(expCloud.match.subGroup, "Sky, KI og apper");
    }
  });

  it("excludes placeholder labels from matching and saving", () => {
    assert.equal(isPlaceholderCategory("Annen inntekt"), true);
    assert.equal(isPlaceholderCategory("Annet abonnement"), true);
    assert.equal(isPlaceholderCategory("Annette"), false);

    const state = matchCategoryInput("income", "Annen inntekt");
    assert.equal(state.status, "custom");
    if (state.status === "custom") {
      assert.equal(state.canSave, false);
    }

    const shortState = matchCategoryInput("income", "A");
    assert.equal(shortState.status, "custom");
    if (shortState.status === "custom") {
      assert.equal(shortState.canSave, false);
    }
  });

  it("adds, deduplicates, merges, and matches saved custom categories", () => {
    let custom = addCustomCategory(undefined, "income", "  Styrehonorar ");
    // Duplicate (case-insensitive) and built-in are ignored
    custom = addCustomCategory(custom, "income", "styrehonorar");
    custom = addCustomCategory(custom, "income", "Barnetrygd");
    assert.deepEqual(custom.income, ["Styrehonorar"]);

    const incomeGroups = getIncomeGroups(custom);
    assert.equal(incomeGroups[0][0], CUSTOM_CATEGORY_GROUP);
    assert.deepEqual(incomeGroups[0][1], ["Styrehonorar"]);

    const matched = matchCategoryInput("income", "styrehonorar", custom);
    assert.equal(matched.status, "matched");
    if (matched.status === "matched") {
      assert.equal(matched.match.group, CUSTOM_CATEGORY_GROUP);
      assert.equal(matched.match.label, "Styrehonorar");
      assert.equal(matched.match.isCustom, true);
    }

    custom = addCustomCategory(custom, "insurance", "Campingvognforsikring");
    const insTypes = getInsuranceTypes(custom);
    assert.ok(insTypes.indexOf("Campingvognforsikring") >= 0);
    assert.ok(
      insTypes.indexOf("Campingvognforsikring") <
        insTypes.indexOf("Annen forsikring"),
    );

    custom = addCustomCategory(custom, "expense", "Kaffe");
    assert.equal(getExpenseGroups(custom)[0][0], CUSTOM_CATEGORY_GROUP);

    custom = addCustomCategory(custom, "subscription", "Perplexity Pro");
    assert.equal(getSubscriptionGroups(custom)[0][0], CUSTOM_CATEGORY_GROUP);
  });

  it("sanitizes malformed customCategories input cleanly", () => {
    const cleaned = normalizeCustomCategories({
      income: [
        "  Bonus  ",
        "Feriepenger",
        "Styrehonorar",
        "styrehonorar",
        "",
        42,
        "Annen inntekt",
      ],
      expense: null,
    });
    assert.deepEqual(cleaned.income, ["Styrehonorar"]);
    assert.deepEqual(cleaned.expense, []);
    assert.deepEqual(cleaned.insurance, []);
    assert.deepEqual(cleaned.subscription, []);
  });

  it("matches business catalogs in nb and en while excluding personal-only items", () => {
    // Personal-only income item must NOT match in business budget
    const childSupport = matchCategoryInput("income", "Barnebidrag", undefined, {
      budgetType: "business",
    });
    assert.equal(childSupport.status, "custom");

    const businessIncomeGroups = getIncomeGroups(undefined, "business");
    const businessIncomeItems = businessIncomeGroups.flatMap(([, items]) => items);
    assert.equal(businessIncomeItems.includes("Barnebidrag"), false);
    assert.equal(businessIncomeItems.includes("Tjenestesalg"), true);

    // Business income (nb + en)
    const serviceRevNb = matchCategoryInput("income", "tjenestesalg", undefined, {
      budgetType: "business",
    });
    assert.equal(serviceRevNb.status, "matched");
    if (serviceRevNb.status === "matched") {
      assert.equal(serviceRevNb.match.group, "Salg og fakturering");
      assert.equal(serviceRevNb.match.label, "Tjenestesalg");
    }

    const vatRefundEn = matchCategoryInput("income", "VAT refund", undefined, {
      budgetType: "business",
    });
    assert.equal(vatRefundEn.status, "matched");
    if (vatRefundEn.status === "matched") {
      assert.equal(vatRefundEn.match.group, "Tilskudd og støtte");
      assert.equal(vatRefundEn.match.label, "MVA-refusjon");
    }

    // Business insurance (nb + en)
    const workersCompNb = matchCategoryInput(
      "insurance",
      "yrkesskadeforsikring",
      undefined,
      { budgetType: "business" },
    );
    assert.equal(workersCompNb.status, "matched");
    if (workersCompNb.status === "matched") {
      assert.equal(workersCompNb.match.label, "Yrkesskadeforsikring");
    }

    const workersCompEn = matchCategoryInput(
      "insurance",
      "Workers' compensation",
      undefined,
      { budgetType: "business" },
    );
    assert.equal(workersCompEn.status, "matched");
    if (workersCompEn.status === "matched") {
      assert.equal(workersCompEn.match.label, "Yrkesskadeforsikring");
    }

    // Business subscription (both direct and nested under ExpenseForm)
    const fiken = matchCategoryInput("subscription", "fiken", undefined, {
      budgetType: "business",
    });
    assert.equal(fiken.status, "matched");
    if (fiken.status === "matched") {
      assert.equal(fiken.match.group, "Regnskap og økonomi");
      assert.equal(fiken.match.label, "Fiken");
    }

    const fikenInExpense = matchCategoryInput("expense", "Fiken", undefined, {
      budgetType: "business",
    });
    assert.equal(fikenInExpense.status, "matched");
    if (fikenInExpense.status === "matched") {
      assert.equal(fikenInExpense.match.group, "Abonnement");
      assert.equal(fikenInExpense.match.subGroup, "Regnskap og økonomi");
      assert.equal(fikenInExpense.match.label, "Fiken");
    }

    // Business expense (nb + en)
    const payrollTaxNb = matchCategoryInput(
      "expense",
      "Arbeidsgiveravgift",
      undefined,
      { budgetType: "business" },
    );
    assert.equal(payrollTaxNb.status, "matched");
    if (payrollTaxNb.status === "matched") {
      assert.equal(payrollTaxNb.match.group, "Lønn og personal");
      assert.equal(payrollTaxNb.match.label, "Arbeidsgiveravgift");
    }

    const payrollTaxEn = matchCategoryInput(
      "expense",
      "Employer payroll tax",
      undefined,
      { budgetType: "business" },
    );
    assert.equal(payrollTaxEn.status, "matched");
    if (payrollTaxEn.status === "matched") {
      assert.equal(payrollTaxEn.match.group, "Lønn og personal");
      assert.equal(payrollTaxEn.match.label, "Arbeidsgiveravgift");
    }

    // Business insurance matched under expense Forsikringer group
    const insInExpense = matchCategoryInput(
      "expense",
      "Yrkesskadeforsikring",
      undefined,
      { budgetType: "business" },
    );
    assert.equal(insInExpense.status, "matched");
    if (insInExpense.status === "matched") {
      assert.equal(insInExpense.match.group, "Forsikringer");
      assert.equal(insInExpense.match.label, "Yrkesskadeforsikring");
    }

    // Business custom categories deduplicate against business built-ins (not personal built-ins)
    const cleanedBusiness = normalizeCustomCategories(
      {
        income: ["Varesalg", "Barnebidrag"],
        expense: ["Arbeidsgiveravgift", "Egen bedriftskostnad"],
        insurance: ["Yrkesskadeforsikring", "Transportforsikring"],
        subscription: ["Fiken", "Eget fagsystem"],
      },
      "business",
    );
    assert.deepEqual(cleanedBusiness.income, ["Barnebidrag"]);
    assert.deepEqual(cleanedBusiness.expense, ["Egen bedriftskostnad"]);
    assert.deepEqual(cleanedBusiness.insurance, ["Transportforsikring"]);
    assert.deepEqual(cleanedBusiness.subscription, ["Eget fagsystem"]);
  });
});
