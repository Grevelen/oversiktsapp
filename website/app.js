(function () {
  var header = document.querySelector(".site-header--hero");
  if (header) {
    var onScroll = function () {
      if (window.scrollY > 12) {
        header.classList.add("is-scrolled");
      } else {
        header.classList.remove("is-scrolled");
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  var workbench = document.querySelector("[data-workbench]");
  if (!workbench) return;

  var lang = document.documentElement.lang === "en" ? "en" : "nb";

  var DATA = {
    nb: {
      currency: "kr",
      periodSuffix: { month: "/ mnd", year: "/ år" },
      datasets: {
        personal: {
          title: "Privat budsjett · Til overs",
          subtitleMonth: "Etter faste utgifter, avtaler og sparing hver måned",
          subtitleYear: "Beregnet årsoverskudd etter alle faste poster",
          income: 42500,
          expenses: 24800,
          saving: 7500,
          rows: [
            { name: "Fastlønn etter skatt", meta: "Inntekt · Fast månedlig", amount: 42500, type: "positive" },
            { name: "Bolig og strøm", meta: "Utgift · Faste bokostnader", amount: -16400, type: "expense" },
            { name: "Mat, transport og hverdag", meta: "Utgift · Variable poster", amount: -6200, type: "expense" },
            { name: "Forsikringer og abonnement", meta: "5 løpende avtaler", amount: -2200, type: "expense" },
            { name: "Buffer og indeksfond", meta: "Sparing · 2 aktive sparemål", amount: 7500, type: "saving" }
          ]
        },
        family: {
          title: "Familiebudsjett · Felles til overs",
          subtitleMonth: "Fordelt mellom 2 personer og felles husholdning",
          subtitleYear: "Samlet årsoverskudd for hele husholdningen",
          income: 86000,
          expenses: 51400,
          saving: 16000,
          rows: [
            { name: "Samlet husholdningsinntekt", meta: "2 personer · Månedlig", amount: 86000, type: "positive" },
            { name: "Boliglån, felleskostnader og strøm", meta: "Felles · Fordelt 50 / 50", amount: -28600, type: "expense" },
            { name: "Dagligvare, barnehage og fritid", meta: "Felles · Løpende utgifter", amount: -17900, type: "expense" },
            { name: "Hus-, bil- og reiseforsikring", meta: "7 avtaler med fornyelsesdato", amount: -4900, type: "expense" },
            { name: "Ferie, vedlikehold og langsiktig", meta: "Sparing · 3 felles sparemål", amount: 16000, type: "saving" }
          ]
        },
        business: {
          title: "Bedriftsbudsjett · Driftsresultat eks. mva",
          subtitleMonth: "Oversikt over driftsinntekter, kostnader og likviditet",
          subtitleYear: "Estimert årsresultat eks. mva fordelt per avdeling",
          income: 194000,
          expenses: 118500,
          saving: 28000,
          rows: [
            { name: "Fakturerte driftsinntekter", meta: "Salg og faste retainer-avtaler", amount: 194000, type: "positive" },
            { name: "Lønn, arbeidsgiveravgift og drift", meta: "Avdeling Drift og Salg", amount: -89000, type: "expense" },
            { name: "Kontor, programvare og regnskap", meta: "Avdeling IT og Administrasjon", amount: -21500, type: "expense" },
            { name: "Bedriftsforsikring og lisenser", meta: "Årlige og månedlige avtaler", amount: -8000, type: "expense" },
            { name: "Skattebuffer og likviditetsreserve", meta: "Likviditet · 8,4 mnd runway", amount: 28000, type: "saving" }
          ]
        }
      }
    },
    en: {
      currency: "EUR",
      periodSuffix: { month: "/ mo", year: "/ yr" },
      datasets: {
        personal: {
          title: "Personal budget · Left over",
          subtitleMonth: "Remaining after fixed expenses, plans, and savings each month",
          subtitleYear: "Projected annual surplus across all recurring entries",
          income: 4200,
          expenses: 2450,
          saving: 750,
          rows: [
            { name: "Net salary", meta: "Income · Monthly recurring", amount: 4200, type: "positive" },
            { name: "Housing and utilities", meta: "Expense · Fixed living costs", amount: -1620, type: "expense" },
            { name: "Groceries and daily life", meta: "Expense · Variable entries", amount: -610, type: "expense" },
            { name: "Insurance and subscriptions", meta: "5 recurring agreements", amount: -220, type: "expense" },
            { name: "Emergency fund and index", meta: "Savings · 2 active goals", amount: 750, type: "saving" }
          ]
        },
        family: {
          title: "Family budget · Shared surplus",
          subtitleMonth: "Split across 2 people and shared household categories",
          subtitleYear: "Combined yearly surplus across the household",
          income: 8400,
          expenses: 5050,
          saving: 1550,
          rows: [
            { name: "Combined household income", meta: "2 people · Monthly", amount: 8400, type: "positive" },
            { name: "Mortgage, HOA, and energy", meta: "Shared · Split 50 / 50", amount: -2800, type: "expense" },
            { name: "Groceries, childcare, and transit", meta: "Shared · Recurring expenses", amount: -1760, type: "expense" },
            { name: "Home, auto, and travel policies", meta: "7 renewals tracked", amount: -490, type: "expense" },
            { name: "Travel, home reserve, and long term", meta: "Savings · 3 shared goals", amount: 1550, type: "saving" }
          ]
        },
        business: {
          title: "Business budget · Operating margin ex. VAT",
          subtitleMonth: "Operating revenue, department costs, and cash reserve",
          subtitleYear: "Projected annual operating result ex. VAT by department",
          income: 19400,
          expenses: 11850,
          saving: 2800,
          rows: [
            { name: "Invoiced operating revenue", meta: "Sales and recurring retainers", amount: 19400, type: "positive" },
            { name: "Payroll and core operations", meta: "Operations and Sales", amount: -8900, type: "expense" },
            { name: "Office, software, and accounting", meta: "IT and Administration", amount: -2150, type: "expense" },
            { name: "Commercial policies and licenses", meta: "Annual and monthly terms", amount: -800, type: "expense" },
            { name: "Tax buffer and cash reserve", meta: "Liquidity · 8.4 mo runway", amount: 2800, type: "saving" }
          ]
        }
      }
    }
  };

  var state = { mode: "personal", period: "month" };
  var locale = lang === "en" ? "en-IE" : "nb-NO";
  var cfg = DATA[lang];

  function formatMoney(value, withSign) {
    var absVal = Math.abs(Math.round(value));
    var formatted = absVal.toLocaleString(locale);
    var prefix = "";
    if (withSign) {
      prefix = value >= 0 ? "+" : "−";
    } else if (value < 0) {
      prefix = "−";
    }
    if (lang === "en") {
      return prefix + "€" + formatted;
    }
    return prefix + formatted + " kr";
  }

  var els = {
    title: workbench.querySelector("[data-wb-title]"),
    net: workbench.querySelector("[data-wb-net]"),
    sub: workbench.querySelector("[data-wb-sub]"),
    income: workbench.querySelector("[data-wb-income]"),
    expenses: workbench.querySelector("[data-wb-expenses]"),
    saving: workbench.querySelector("[data-wb-saving]"),
    segExpense: workbench.querySelector("[data-seg-expense]"),
    segSaving: workbench.querySelector("[data-seg-saving]"),
    segLeft: workbench.querySelector("[data-seg-left]"),
    pctExpense: workbench.querySelector("[data-pct-expense]"),
    pctSaving: workbench.querySelector("[data-pct-saving]"),
    pctLeft: workbench.querySelector("[data-pct-left]"),
    rowsPeriod: workbench.querySelector("[data-wb-period-label]"),
    list: workbench.querySelector("[data-wb-list]")
  };

  function render() {
    var ds = cfg.datasets[state.mode];
    var mult = state.period === "year" ? 12 : 1;
    var income = ds.income * mult;
    var expenses = ds.expenses * mult;
    var saving = ds.saving * mult;
    var left = income - expenses - saving;

    els.title.textContent = ds.title;
    els.net.textContent = formatMoney(left, false) + " " + cfg.periodSuffix[state.period];
    els.sub.textContent = state.period === "year" ? ds.subtitleYear : ds.subtitleMonth;
    els.income.textContent = formatMoney(income, false);
    els.expenses.textContent = formatMoney(expenses, false);
    els.saving.textContent = formatMoney(saving, false);

    var pExp = Math.round((expenses / income) * 100);
    var pSav = Math.round((saving / income) * 100);
    var pLeft = Math.max(0, 100 - pExp - pSav);

    els.segExpense.style.width = pExp + "%";
    els.segSaving.style.width = pSav + "%";
    els.segLeft.style.width = pLeft + "%";

    els.pctExpense.textContent = pExp + "%";
    els.pctSaving.textContent = pSav + "%";
    els.pctLeft.textContent = pLeft + "%";

    els.rowsPeriod.textContent = state.period === "year"
      ? (lang === "en" ? "Annual total" : "Årstall")
      : (lang === "en" ? "Monthly total" : "Månedstall");

    els.list.innerHTML = "";
    ds.rows.forEach(function (row) {
      var li = document.createElement("li");
      li.className = "wb-row";

      var leftCol = document.createElement("div");
      var name = document.createElement("span");
      name.className = "wb-row-name";
      name.textContent = row.name;
      var meta = document.createElement("span");
      meta.className = "wb-row-meta";
      meta.textContent = row.meta;
      leftCol.appendChild(name);
      leftCol.appendChild(meta);

      var amt = document.createElement("span");
      amt.className = "wb-row-amount" +
        (row.type === "positive" ? " wb-row-amount--positive" : "") +
        (row.type === "saving" ? " wb-row-amount--saving" : "");
      amt.textContent = formatMoney(row.amount * mult, row.type !== "saving");

      li.appendChild(leftCol);
      li.appendChild(amt);
      els.list.appendChild(li);
    });
  }

  workbench.querySelectorAll("[data-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.mode = btn.getAttribute("data-mode");
      workbench.querySelectorAll("[data-mode]").forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      render();
    });
  });

  workbench.querySelectorAll("[data-period]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.period = btn.getAttribute("data-period");
      workbench.querySelectorAll("[data-period]").forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      render();
    });
  });

  render();
})();
