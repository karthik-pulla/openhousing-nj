/* College-graduate calculator (students.html).
 * Reads only published files:
 *   ../data/published/students.web.json           NJ schools and majors (College Scorecard), tax rules, town centroids
 *   ../data/published/openhousing_nj.web.json     home values, property tax, rent, obligations per town
 *   ../data/published/affordability_history.web.json  price- and rent-to-income by ACS release (past trends)
 *   ../data/manifest.json                          data periods of the housing sources
 * Nothing typed here is saved or sent anywhere; choices live only in the page address. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  var has = function (v) { return v !== null && v !== undefined && v !== "" && !(typeof v === "number" && isNaN(v)); };
  var money = function (v, step) { if (!has(v)) return "–"; step = step || (Math.abs(v) >= 100000 ? 1000 : Math.abs(v) >= 1000 ? 100 : 10); return (v < 0 ? "−$" : "$") + (Math.round(Math.abs(v) / step) * step).toLocaleString("en-US"); };
  var mo = function (v) { return money(v, 10); };
  var pct = function (v) { return has(v) ? Math.round(v * 100) + "%" : "–"; };
  var ratio = function (v) { return has(v) ? v.toFixed(1) + "×" : "–"; };
  var fmtDate = function (iso) { var d = new Date(iso); return isNaN(d) ? (iso || "") : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); };

  var S = { unitid: null, prog: "", hz: 1, own: null, dp: 20, dpMode: "std", loans: true, tab: "rent", sort: "afford", county: "", open: null, showAll: {} };
  var D = { stu: null, towns: [], trend: null, man: null, src: {} };
  var SCHOOL = {}, NAME_TO_ID = {};

  // ------------------------------------------------------------------ sources: every number links to its original website
  var LINKS = {};
  function src(key, label) {
    var L = LINKS[key]; if (!L) return "";
    return '<a class="src" href="' + esc(L.url) + '" target="_blank" rel="noopener" title="' + esc(L.title) + '">' + esc(label || L.short) + "</a>";
  }
  function buildLinks() {
    var T = D.stu.tax, man = D.src, sc = D.stu;
    var school = SCHOOL[S.unitid];
    LINKS = {
      scorecard: { short: "College Scorecard", url: school ? "https://collegescorecard.ed.gov/school/?" + school.unitid : "https://collegescorecard.ed.gov/",
                   title: "U.S. Department of Education, College Scorecard (" + (sc.vintage || "") + "). Earnings: " + ((sc.cohorts || {}).program_earn_1yr || "") },
      irs: { short: "IRS", url: T.federal_income_tax.url, title: T.federal_income_tax.source },
      fica: { short: "IRS", url: T.social_security.url, title: T.social_security.source + ": Social Security " + (T.social_security.rate * 100) + "% up to $" + T.social_security.wage_base.toLocaleString("en-US") + "; Medicare " + (T.medicare.rate * 100) + "%" },
      njtax: { short: "NJ Division of Taxation", url: T.nj_income_tax.url, title: T.nj_income_tax.source },
      njdol: { short: "NJ Dept. of Labor", url: T.nj_payroll.url, title: T.nj_payroll.detail },
      hud: { short: "HUD", url: T.affordability.url, title: T.affordability.source },
      pmi: { short: "CFPB", url: T.mortgage.pmi_url, title: T.mortgage.pmi_source },
      dti: { short: "CFPB", url: T.mortgage.dti_url, title: T.mortgage.dti_source },
      acs: { short: "Census ACS", url: "https://www.census.gov/programs-surveys/acs", title: "U.S. Census Bureau, American Community Survey 5-year estimates (" + ((man.acs_municipal || {}).vintage || "") + ")" },
      acshist: { short: "Census ACS", url: "https://www.census.gov/programs-surveys/acs", title: "U.S. Census Bureau, ACS 5-year estimates, every release (" + ((man.acs_rent_history || {}).vintage || "") + ")" },
      tax: { short: "NJ DCA", url: (man.property_tax_municipal || {}).url || "https://www.nj.gov/dca/dlgs/resources/Property_Tax_info.shtml", title: "NJ Department of Community Affairs, " + ((man.property_tax_municipal || {}).vintage || "Property Tax Tables") },
      fred: { short: "Freddie Mac", url: (man.fred_mortgage30 || {}).url || "https://fred.stlouisfed.org/series/MORTGAGE30US", title: "Freddie Mac Primary Mortgage Market Survey via FRED: " + ((man.fred_mortgage30 || {}).vintage || "") },
      fourth: { short: "NJ DCA", url: "../data/static/fourth_round/FourthRoundCalculation_Methodology.pdf", title: "NJ Department of Community Affairs, " + ((man.fourth_round_municipal || {}).vintage || "Fourth Round calculation") }
    };
  }

  // ------------------------------------------------------------------ load
  function getJSON(u) { return fetch(u, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); }); }
  Promise.all([getJSON("../data/published/students.web.json"), getJSON("../data/published/openhousing_nj.web.json"),
               getJSON("../data/manifest.json"), getJSON("../data/published/affordability_history.web.json")]).then(function (res) {
    D.stu = res[0]; D.man = res[2]; D.trend = res[3];
    (D.man.sources || []).forEach(function (s) { D.src[s.name] = s; });
    var cols = D.stu.school_columns;
    D.stu.schools.forEach(function (a) { var o = {}; cols.forEach(function (c, i) { o[c] = a[i]; }); SCHOOL[o.unitid] = o; });
    var tc = res[1].columns, ix = {}; tc.forEach(function (c, i) { ix[c] = i; });
    var keep = ["geoid", "name", "county", "home_value", "home_value_source", "avg_property_tax_bill", "median_gross_rent", "mortgage_rate_pct",
                "present_need", "prospective_need_capped", "qualified_urban_aid"];
    D.towns = res[1].data.map(function (a) { var o = {}; keep.forEach(function (c) { o[c] = a[ix[c]]; }); o.geoid = String(o.geoid); o.ll = D.stu.towns[o.geoid]; return o; });
    D.trendIdx = D.trend.years;
    fillSchools(); fillCounties(); readHash(); wire(); render();
    $("stu-updated").textContent = "Earnings: " + (D.stu.vintage || "College Scorecard") + ". Taxes: " + D.stu.tax.tax_year + " rules. Housing data updated " + fmtDate(D.man.published_at) + ".";
  }).catch(function (e) {
    $("stu-results").innerHTML = '<p class="muted">The data couldn’t be loaded (' + esc(e.message) + ").</p>";
  });

  // School search: a custom list (the browser's own <datalist> doesn't show in every browser).
  var ALL = [], hits = [], active = -1;
  // Common nicknames and former names that initials can't produce, keyed by College Scorecard ID.
  var ALIASES = {
    186380: "RU RUNB NB",
    186399: "RUN",
    186371: "RUC",
    185590: "Montclair",
    186867: "Stevens SIT Hoboken",
    186876: "Richard Stockton College",
    187046: "TESC Thomas Edison State College",
    185536: "Middlesex County College MCC",
    187198: "Union County College UCC",
    186432: "Saint Peters College St Peters",
    186618: "College of Saint Elizabeth St Elizabeth",
    184791: "Rowan College at Gloucester County RCGC",
    184205: "Cumberland County College",
    184612: "Felician College",
    183910: "Caldwell College",
    184773: "Georgian Court College",
    183974: "Centenary College",
    186584: "SHU",
    184694: "FDU Florham Madison",
    184603: "FDU Metro Teaneck",
    187444: "WPU William Patterson Willy P"
  };
  var STOP = { of: 1, the: 1, and: 1, at: 1, for: 1, in: 1, de: 1 };
  function norm(t) { return t.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }
  /* Initials worked out from a name: all words (TCONJ), skipping small words (NJIT, FDU), keeping a leading "The" (TCNJ),
     for the full name and for the part before the campus ("Fairleigh Dickinson University-Florham Campus" -> FDU, FDUFC). */
  function acronyms(name) {
    var out = {}, parts = [name, name.split(/\s*-\s*/)[0]];
    parts.forEach(function (p) {
      var w = norm(p).split(" ").filter(Boolean);
      if (w.length < 2) return;
      var all = w.map(function (x) { return x[0]; }).join("");
      var noStop = w.filter(function (x) { return !STOP[x]; }).map(function (x) { return x[0]; }).join("");
      var lead = w.filter(function (x, i) { return i === 0 || !STOP[x]; }).map(function (x) { return x[0]; }).join("");
      [all, noStop, lead].forEach(function (a) { if (a.length >= 2) out[a] = 1; });
    });
    var campus = name.split(/\s*-\s*/)[1];
    if (campus) { var cw = norm(campus).split(" ").filter(function (x) { return x && !STOP[x] && x !== "campus"; }); if (cw.length >= 2) out[cw.map(function (x) { return x[0]; }).join("")] = 1; }
    return Object.keys(out);
  }
  function fillSchools() {
    ALL = Object.keys(SCHOOL).map(function (k) { return SCHOOL[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    $("n-schools").textContent = ALL.length;
    ALL.forEach(function (s) {
      NAME_TO_ID[(s.name + " (" + s.city + ")").toLowerCase()] = s.unitid;
      s._hay = norm(s.name + " " + s.city + " " + (ALIASES[s.unitid] || ""));
      s._ali = norm(ALIASES[s.unitid] || "").split(" ").filter(function (x) { return x && x.length <= 6; });
      s._acr = acronyms(s.name).concat(s._ali);
    });
  }
  function search(q) {
    var words = norm(q).split(" ").filter(Boolean);
    if (!words.length) return ALL.slice();
    var score = function (s) {
      var sc = 0;
      for (var i = 0; i < words.length; i++) {
        var w = words[i], inHay = s._hay.indexOf(w) >= 0, acrEq = s._acr.indexOf(w) >= 0;
        var acrPre = w.length >= 2 && s._acr.some(function (a) { return a.indexOf(w) === 0; });
        if (!inHay && !acrPre) return -1;
        sc += s._ali.indexOf(w) >= 0 ? 4 : acrEq ? 3 : (s._hay.indexOf(w) === 0 || s._hay.indexOf(" " + w) >= 0) ? 2 : 1;
      }
      return sc;
    };
    return ALL.map(function (s) { return [s, score(s)]; }).filter(function (p) { return p[1] >= 0; })
      .sort(function (a, b) { return b[1] - a[1] || a[0].name.localeCompare(b[0].name); }).map(function (p) { return p[0]; });
  }
  function openList(q) {
    hits = search(q); active = hits.length ? 0 : -1;
    var ul = $("school-list");
    ul.innerHTML = hits.length ? hits.slice(0, 60).map(function (s, i) {
      return '<li role="option" id="sch-' + s.unitid + '" data-id="' + s.unitid + '"' + (i === active ? ' aria-selected="true"' : "") + "><b>" + esc(s.name) + "</b><small>" + esc(s.city) + (s.ownership ? " · " + esc(s.ownership) : "") + "</small></li>";
    }).join("") + (hits.length > 60 ? '<li class="more" aria-disabled="true">' + (hits.length - 60) + " more: keep typing</li>" : "")
      : '<li class="more" aria-disabled="true">No New Jersey school matches. Try part of the name or the town.</li>';
    ul.hidden = false; $("school-q").setAttribute("aria-expanded", "true");
    $("school-q").setAttribute("aria-activedescendant", active >= 0 ? "sch-" + hits[active].unitid : "");
  }
  function closeList() { $("school-list").hidden = true; $("school-q").setAttribute("aria-expanded", "false"); }
  function moveActive(d) {
    if (!hits.length) return;
    active = (active + d + Math.min(hits.length, 60)) % Math.min(hits.length, 60);
    document.querySelectorAll("#school-list [role=option]").forEach(function (li, i) { if (i === active) { li.setAttribute("aria-selected", "true"); li.scrollIntoView({ block: "nearest" }); } else li.removeAttribute("aria-selected"); });
    $("school-q").setAttribute("aria-activedescendant", "sch-" + hits[active].unitid);
  }
  function pickSchool(id) {
    id = Number(id); if (!SCHOOL[id]) return;
    closeList();
    $("school-q").value = SCHOOL[id].name + " (" + SCHOOL[id].city + ")";
    if (id !== S.unitid) { S.unitid = id; S.prog = ""; S.open = null; S.showAll = {}; fillPrograms(); render(); }
  }
  function fillCounties() {
    var c = []; D.towns.forEach(function (t) { if (c.indexOf(t.county) < 0) c.push(t.county); }); c.sort();
    S.counties = c;
  }

  // ------------------------------------------------------------------ programs for the chosen school
  var LEVEL = { 1: "Certificates", 2: "Associate's degrees", 3: "Bachelor's degrees", 4: "Post-baccalaureate certificates", 5: "Master's degrees",
                6: "Doctoral degrees", 7: "Professional degrees (law, medicine, etc.)", 8: "Graduate certificates" };
  function programs(unitid) {
    var P = (D.stu.programs[String(unitid)] || []), cols = D.stu.program_columns;
    return P.map(function (a) { var o = {}; cols.forEach(function (c, i) { o[c] = a[i]; }); o.key = o.cip4 + "-" + o.credential_level; return o; });
  }
  function fillPrograms() {
    var sel = $("prog"), s = SCHOOL[S.unitid];
    if (!s) { sel.innerHTML = "<option>Choose a school first</option>"; sel.disabled = true; $("prog-help").textContent = ""; return; }
    var P = programs(S.unitid), byLevel = {};
    P.forEach(function (p) { (byLevel[p.credential_level] = byLevel[p.credential_level] || []).push(p); });
    var html = '<option value="">All graduates of this school</option>';
    Object.keys(byLevel).sort(function (a, b) { return a - b; }).forEach(function (lv) {
      html += '<optgroup label="' + esc(LEVEL[lv] || "Other") + '">' + byLevel[lv].sort(function (a, b) { return a.program.localeCompare(b.program); }).map(function (p) {
        var e = S.hz === 4 ? p.earn_4yr : p.earn_1yr;
        return '<option value="' + p.key + '">' + esc(p.program) + (has(e) ? "" : " (no earnings reported)") + "</option>";
      }).join("") + "</optgroup>";
    });
    sel.innerHTML = html; sel.disabled = false;
    if (S.prog && P.some(function (p) { return p.key === S.prog; })) sel.value = S.prog; else { S.prog = ""; sel.value = ""; }
    var withE = P.filter(function (p) { return has(S.hz === 4 ? p.earn_4yr : p.earn_1yr); }).length;
    $("prog-help").textContent = P.length ? withE + " of " + P.length + " majors here have earnings reported " + (S.hz === 4 ? "4 years" : "1 year") + " after graduating. The rest use the school-wide figure." : "This school has no majors listed in the College Scorecard.";
  }

  // ------------------------------------------------------------------ the numbers
  function chosen() {
    var s = SCHOOL[S.unitid]; if (!s) return null;
    var P = S.prog ? programs(S.unitid).filter(function (p) { return p.key === S.prog; })[0] : null;
    var key = S.hz === 4 ? "earn_4yr" : "earn_1yr", nkey = key + "_n";
    var out = { school: s, prog: P, horizon: S.hz };
    if (has(S.own)) { out.salary = S.own; out.basis = "own"; }
    else if (P && has(P[key])) { out.salary = P[key]; out.n = P[nkey]; out.basis = "program"; }
    else if (has(s[key])) { out.salary = s[key]; out.n = s[nkey]; out.basis = P ? "school-fallback" : "school"; }
    else { out.salary = null; out.basis = "none"; }
    var loan = P && has(P.debt_monthly) ? { m: P.debt_monthly, d: P.debt_median, from: "program" } : has(s.debt_monthly) ? { m: s.debt_monthly, d: s.debt_median, from: "school" } : null;
    out.loan = S.loans ? loan : null; out.loanAvail = loan;
    return out;
  }
  function townCalc(t, c, pay) {
    var A = D.stu.tax.affordability, gm = c.salary / 12, rate = t.mortgage_rate_pct;
    var o = { t: t };
    if (has(t.home_value) && has(t.avg_property_tax_bill)) {
      o.mort = TaxCalc.mortgageYearly(t.home_value, rate, S.dp, D.stu.tax.mortgage.loan_term_years) / 12;
      o.taxm = t.avg_property_tax_bill / 12;
      o.own = o.mort + o.taxm; o.ownShare = gm > 0 ? o.own / gm : null; o.ownCat = TaxCalc.category(o.ownShare, A);
    }
    if (has(t.median_gross_rent)) { o.rent = t.median_gross_rent; o.rentShare = gm > 0 ? o.rent / gm : null; o.rentCat = TaxCalc.category(o.rentShare, A); }
    if (c.school && has(c.school.lat) && t.ll) o.mi = miles(c.school.lat, c.school.lon, t.ll[0], t.ll[1]);
    var left = pay.take_home / 12 - (c.loan ? c.loan.m : 0);
    o.leftRent = has(o.rent) ? left - o.rent : null; o.leftOwn = has(o.own) ? left - o.own : null;
    return o;
  }
  function miles(a, b, c, d) {
    var R = 3958.8, r = Math.PI / 180, dl = (c - a) * r, dn = (d - b) * r;
    var h = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function trendOf(geoid, k) {
    var T = D.trend, row = T.towns[geoid] || [], pts = [];
    T.years.forEach(function (y, i) { var p = row[i]; if (p && has(p[k])) pts.push([y, p[k]]); });
    return pts;
  }

  // ------------------------------------------------------------------ render
  var CAT = { afford: "Can afford", stretch: "Stretch", reach: "Out of reach" };
  var CAT_NOTE = { afford: "30% of income or less", stretch: "30–50% of income", reach: "over 50% of income" };
  function render() {
    buildLinks();
    var out = $("stu-results"), c = chosen();
    $("dp-custom").hidden = S.dpMode !== "custom";
    $("dp-help").innerHTML = S.dp >= 20 ? "20% down avoids private mortgage insurance on a conventional loan " + "(" + src("pmi") + ")."
      : "Below 20% down, lenders usually add private mortgage insurance. It varies by lender and credit, so it isn’t included " + "(" + src("pmi") + ").";
    if (!c) { out.innerHTML = '<p class="muted stu-empty">Choose your school to see your results.</p>'; $("loan-help").textContent = ""; $("stu-towns").hidden = true; writeHash(); return; }
    var la = c.loanAvail;
    $("loan-help").innerHTML = la ? "Typical federal loan payment: " + mo(la.m) + " a month on a 10-year plan (median debt " + money(la.d) + (la.from === "program" ? ", this major" : ", all graduates of this school") + ") " + src("scorecard") + ". Private loans aren’t included."
      : "The College Scorecard reports no loan figure here.";
    if (!has(c.salary)) { out.innerHTML = '<p class="muted stu-empty">The College Scorecard doesn’t report earnings for this school. Tick "Use my own salary" to enter one.</p>'; $("stu-towns").hidden = true; writeHash(); return; }

    var pay = TaxCalc.paycheck(c.salary, D.stu.tax), gm = c.salary / 12, A = D.stu.tax.affordability;
    var list = D.towns.map(function (t) { return townCalc(t, c, pay); });
    var counts = function (k) { var o = { afford: 0, stretch: 0, reach: 0, n: 0 }; list.forEach(function (x) { var v = x[k]; if (v) { o[v]++; o.n++; } }); return o; };
    var cr = counts("rentCat"), co = counts("ownCat");
    var rate = D.towns[0].mortgage_rate_pct;

    var html = '<section class="stu-sum"><h2>Your summary</h2>' + summary(c, pay, cr, co, rate) + "</section>";
    html += '<div class="stu-grid">' + paycard(c, pay) + budgetcard(c, pay, gm, A) + "</div>";
    out.innerHTML = html;
    var parts = townsSection(list, c, cr, co);
    $("stu-towns-head").innerHTML = parts.head;
    $("stu-towns-lists").innerHTML = parts.lists;
    var wasHidden = $("stu-towns").hidden;
    $("stu-towns").hidden = false;
    updateMap(list, c, cr, co, wasHidden);
    writeHash();
  }

  function salaryLine(c) {
    var s = c.school, P = c.prog, when = c.horizon === 4 ? "4 years" : "1 year";
    if (c.basis === "own") return "You entered a salary of <b>" + money(c.salary) + "</b> a year.";
    if (c.basis === "program") return "Graduates of <b>" + esc(P.program) + "</b> (" + esc(P.credential) + ") at " + esc(s.name) + " earned a median of <b>" + money(c.salary) + "</b> a year " + when + " after graduating " + src("scorecard") + ".";
    var lead = c.basis === "school-fallback" ? "The College Scorecard doesn’t report earnings for " + esc(P.program) + " here, so this uses the school-wide figure: " : "";
    return lead + "Graduates of " + esc(s.name) + " earned a median of <b>" + money(c.salary) + "</b> a year " + when + " after graduating " + src("scorecard") + ".";
  }
  function summary(c, pay, cr, co, rate) {
    var budget = 0.30 * c.salary / 12, p = [];
    p.push(salaryLine(c));
    p.push("After federal income tax " + src("irs") + ", Social Security and Medicare " + src("fica") + ", and New Jersey income tax " + src("njtax") + " and payroll contributions " + src("njdol") +
      ", that’s about <b>" + mo(pay.take_home / 12) + "</b> a month in take-home pay.");
    p.push("Keeping housing to 30% of your income " + src("hud") + " means spending up to <b>" + mo(budget) + "</b> a month.");
    p.push("You could afford the typical rent " + src("acs") + " in <b>" + cr.afford + " of " + cr.n + "</b> towns (" + cr.stretch + " more would be a stretch), and to own the typical home in <b>" +
      co.afford + " of " + co.n + "</b> with " + S.dp + "% down at today’s " + rate.toFixed(2) + "% rate " + src("fred") + ".");
    if (c.loan) p.push("Your typical student loan payment, about <b>" + mo(c.loan.m) + "</b> a month " + src("scorecard") + ", also comes out of your take-home pay.");
    if (S.dp < 20) p.push("With less than 20% down, private mortgage insurance would add to the owning costs shown " + src("pmi") + ".");
    return "<p>" + p.join(" ") + "</p>";
  }
  function paycard(c, pay) {
    var R = D.stu.tax, rows = [
      ["Salary before taxes", c.salary, src("scorecard", c.basis === "own" ? "" : "College Scorecard")],
      ["Federal income tax", -pay.federal_income_tax, src("irs", "IRS " + R.tax_year + " brackets")],
      ["Social Security (6.2%)", -pay.social_security, src("fica", "IRS")],
      ["Medicare (1.45%)", -pay.medicare, src("fica", "IRS")],
      ["New Jersey income tax", -pay.nj_income_tax, src("njtax", "NJ Treasury")],
      ["NJ payroll (unemployment, disability, family leave)", -pay.nj_payroll, src("njdol", "NJ Labor")]
    ];
    return '<section class="card"><h3>Your paycheck</h3><table class="pay"><tbody>' + rows.map(function (r) {
      return "<tr><th scope=\"row\">" + esc(r[0]) + (r[2] && r[0] !== "Salary before taxes" ? ' <span class="s">' + r[2] + "</span>" : r[0] === "Salary before taxes" && c.basis !== "own" ? ' <span class="s">' + r[2] + "</span>" : "") +
        "</th><td>" + money(r[1], 10) + "</td><td class='m'>" + mo(r[1] / 12) + "/mo</td></tr>";
    }).join("") + '</tbody><tfoot><tr><th scope="row">Take-home pay</th><td>' + money(pay.take_home, 10) + "</td><td class='m'><b>" + mo(pay.take_home / 12) + "/mo</b></td></tr></tfoot></table>" +
      '<p class="help">' + R.tax_year + " rules. Single filer living and working in New Jersey; standard deduction; no retirement or health deductions.</p></section>";
  }
  function budgetcard(c, pay, gm, A) {
    var b30 = A.cost_burden * gm, b50 = A.severe_cost_burden * gm, loan = c.loan ? c.loan.m : 0;
    return '<section class="card"><h3>Your housing budget</h3><dl class="bud">' +
      "<div><dt>Affordable " + src("hud") + "</dt><dd>up to <b>" + mo(b30) + "</b>/mo</dd></div>" +
      "<div><dt>Stretch</dt><dd>" + mo(b30) + " to " + mo(b50) + "/mo</dd></div>" +
      "<div><dt>Out of reach</dt><dd>over " + mo(b50) + "/mo</dd></div>" +
      (c.loan ? "<div><dt>Student loan " + src("scorecard") + "</dt><dd>" + mo(loan) + "/mo</dd></div>" : "") +
      "<div><dt>Left after taxes" + (c.loan ? ", loan" : "") + " and an affordable rent</dt><dd>" + mo(pay.take_home / 12 - loan - b30) + "/mo</dd></div>" +
      "</dl><p class=\"help\">Thresholds are shares of your income before taxes. Lenders also look at your debt-to-income ratio " + src("dti") + ": all monthly debt payments, including housing and student loans, divided by gross monthly income.</p></section>";
  }

  function townsSection(list, c, cr, co) {
    var k = S.tab === "own" ? "own" : "rent", catKey = k + "Cat", shareKey = k + "Share";
    var rows = list.filter(function (x) { return x[catKey] && (!S.county || x.t.county === S.county); });
    rows.sort(function (a, b) {
      if (S.sort === "near" && has(a.mi) && has(b.mi)) return a.mi - b.mi;
      return a[shareKey] - b[shareKey];
    });
    var tabs = '<div class="seg stu-tabs" role="group" aria-label="Rent or own">' +
      '<button type="button" class="segb" data-tab="rent" aria-pressed="' + (S.tab === "rent") + '">Renting (' + cr.afford + " affordable)</button>" +
      '<button type="button" class="segb" data-tab="own" aria-pressed="' + (S.tab === "own") + '">Owning (' + co.afford + " affordable)</button></div>";
    var ctrls = '<div class="stu-ctrls"><label>Sort <select id="sort" class="input"><option value="afford"' + (S.sort === "afford" ? " selected" : "") + '>Most affordable first</option>' +
      '<option value="near"' + (S.sort === "near" ? " selected" : "") + ">Closest to " + esc(c.school.name) + "</option></select></label>" +
      '<label>County <select id="county" class="input"><option value="">All counties</option>' + S.counties.map(function (x) { return '<option value="' + esc(x) + '"' + (S.county === x ? " selected" : "") + ">" + esc(x) + "</option>"; }).join("") + "</select></label></div>";
    var groups = ["afford", "stretch", "reach"].map(function (cat) {
      var g = rows.filter(function (x) { return x[catKey] === cat; }), lim = S.showAll[cat] ? g.length : 8;
      return '<section class="tg tg-' + cat + '"><h3><span class="dotc ' + cat + '" aria-hidden="true"></span>' + CAT[cat] + " <small>" + g.length + " towns · " + CAT_NOTE[cat] + "</small></h3>" +
        (g.length ? '<ol class="tl">' + g.slice(0, lim).map(function (x) { return townRow(x, k, c); }).join("") + "</ol>" : '<p class="muted">None' + (S.county ? " in " + esc(S.county) + " County" : "") + ".</p>") +
        (g.length > lim ? '<button type="button" class="linkbtn more-btn" data-more="' + cat + '">Show all ' + g.length + "</button>" : "") + "</section>";
    }).join("");
    var noData = list.filter(function (x) { return !x[catKey]; }).length;
    return { head: tabs + ctrls +
      '<p class="help">' + (k === "own" ? "Monthly cost of owning the typical home: mortgage with " + S.dp + "% down plus the average property tax bill " + src("tax") + ". Insurance and mortgage insurance aren\u2019t included."
        : "Median monthly rent, including utilities " + src("acs") + ".") + (noData ? " " + noData + " towns have no Census figure." : "") + " Hover the map or select a town for its trend and details.</p>",
      lists: '<div class="tgs">' + groups + "</div>" };
  }
  function townRow(x, k, c) {
    var t = x.t, cost = x[k], share = x[k + "Share"], open = S.open === t.geoid;
    var pts = trendOf(t.geoid, k === "own" ? 0 : 1);
    return '<li class="tr' + (open ? " open" : "") + '"><button type="button" class="tr-b" data-town="' + t.geoid + '" aria-expanded="' + open + '">' +
      '<span class="tn">' + esc(t.name) + '<small>' + esc(t.county) + " County" + (has(x.mi) ? " · " + Math.round(x.mi) + " mi" : "") + "</small></span>" +
      spark(pts) + '<span class="tc">' + mo(cost) + "<small>/mo · " + pct(share) + "</small></span></button>" +
      (open ? '<div class="td">' + townSummary(x, k, c, pts) + "</div>" : "") + "</li>";
  }
  function spark(pts) {
    if (pts.length < 2) return '<span class="sp" aria-hidden="true"></span>';
    var W = 64, H = 20, lo = Math.min.apply(null, pts.map(function (p) { return p[1]; })), hi = Math.max.apply(null, pts.map(function (p) { return p[1]; }));
    var x0 = pts[0][0], x1 = pts[pts.length - 1][0];
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + ((p[0] - x0) / ((x1 - x0) || 1) * (W - 2) + 1).toFixed(1) + " " + (H - 2 - (p[1] - lo) / ((hi - lo) || 1) * (H - 4)).toFixed(1); }).join("");
    var up = pts[pts.length - 1][1] > pts[0][1];
    return '<svg class="sp ' + (up ? "up" : "down") + '" viewBox="0 0 ' + W + " " + H + '" aria-hidden="true"><path d="' + d + '"/></svg>';
  }
  function townSummary(x, k, c, pts) {
    var t = x.t, s = [], catTxt = function (cat) { return cat === "afford" ? "affordable" : cat === "stretch" ? "a stretch" : "out of reach"; };
    if (has(x.own)) s.push("The typical home in " + esc(t.name) + " is valued at <b>" + money(t.home_value) + "</b> " + src(t.home_value_source === "ACS median value" ? "acs" : "tax") +
      ". With " + S.dp + "% down, the mortgage would be about " + mo(x.mort) + " a month plus " + mo(x.taxm) + " in property tax " + src("tax") + ": <b>" + pct(x.ownShare) + "</b> of your income, " + catTxt(x.ownCat) + ".");
    if (has(x.rent)) s.push("The median rent is <b>" + mo(x.rent) + "</b> a month " + src("acs") + ": " + pct(x.rentShare) + " of your income, " + catTxt(x.rentCat) + ".");
    var left = k === "own" ? x.leftOwn : x.leftRent;
    if (has(left)) s.push("After taxes" + (c.loan ? ", your student loan" : "") + " and " + (k === "own" ? "owning costs" : "rent") + ", you’d have about <b>" + mo(left) + "</b> a month for everything else.");
    var own = trendOf(t.geoid, 0), rent = trendOf(t.geoid, 1);
    if (own.length >= 2) s.push("Past trend: the typical home’s value went from " + ratio(own[0][1]) + " to " + ratio(own[own.length - 1][1]) + " the county’s median income between the " +
      (own[0][0] - 4) + "–" + own[0][0] + " and " + (own[own.length - 1][0] - 4) + "–" + own[own.length - 1][0] + " Census releases" +
      (rent.length >= 2 ? ", and a year of median rent from " + pct(rent[0][1]) + " to " + pct(rent[rent.length - 1][1]) + " of that income" : "") + " " + src("acshist") + ".");
    if (t.qualified_urban_aid === true || t.qualified_urban_aid === "True") s.push("The state requires no new affordable homes here for 2025–2035 (a Qualified Urban Aid town) " + src("fourth") + ".");
    else if (has(t.prospective_need_capped)) s.push("The state’s target for new affordable homes here for 2025–2035 is <b>" + Number(t.prospective_need_capped).toLocaleString("en-US") + "</b> " + src("fourth") + ".");
    return "<p>" + s.join(" ") + '</p><p class="tl-links"><a href="map.html#town=' + t.geoid + '">Open ' + esc(t.name) + " on the map</a></p>";
  }


  // ------------------------------------------------------------------ map (same look as the map app)
  var MAPBOX_TOKEN = "pk.eyJ1Ijoia2FydGhpa3B1bGxhIiwiYSI6ImNtcm54aTBpODA0MTIyenB6c3ZocmtvZDUifQ.lj2b4gjgCavNcMso7fcI6g";
  var NJ_BOUNDS = [[-75.6, 38.92], [-73.88, 41.36]];
  // Same diverging colors as the rest of the site: blue = affordable, reds = stretch and out of reach.
  var CAT_COLORS = { light: { afford: "#3987e5", stretch: "#ea9a93", reach: "#892b2a" },
                     dark:  { afford: "#3987e5", stretch: "#f1aea8", reach: "#d75853" } };
  var map = null, mapReady = false, styleOk = false, bounds = null, hoverId = null, lastMap = null, labelPts = null;
  function isDark() { return document.documentElement.dataset.theme === "dark"; }
  function catColor(cat) { return CAT_COLORS[isDark() ? "dark" : "light"][cat]; }
  function nodata() { return getComputedStyle(document.documentElement).getPropertyValue("--nodata").trim() || "#d5d8de"; }
  function styleUrl() { return isDark() ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11"; }
  function mapError(msg) { var e = $("stu-map-err"); e.hidden = false; e.textContent = msg + " The lists below show the same towns."; }

  function updateMap(list, c, cr, co, firstShow) {
    lastMap = { list: list, c: c, cr: cr, co: co, by: {} };
    list.forEach(function (x) { lastMap.by[x.t.geoid] = x; });
    renderLegend();
    if (!map) { initMap(); return; }
    if (firstShow) setTimeout(function () { map.resize(); }, 0);
    paintMap();
  }
  function initMap() {
    if (!window.mapboxgl) { mapError("The map library didn’t load."); return; }
    mapboxgl.accessToken = MAPBOX_TOKEN;
    try {
      map = new mapboxgl.Map({ container: "stu-map", style: styleUrl(), bounds: NJ_BOUNDS, fitBoundsOptions: { padding: 24 }, cooperativeGestures: true });
    } catch (e) { mapError("The map couldn’t start (" + e.message + ")."); return; }
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "bottom-right");
    map.on("style.load", function () { styleOk = true; addLayers(); });
    fetch("data/boundaries.geojson").then(function (r) { return r.json(); }).then(function (gj) { bounds = gj; if (styleOk) addLayers(); })
      .catch(function () { mapError("Town boundaries didn’t load."); });
    wireMap();
  }
  function features() {
    var k = S.tab === "own" ? "own" : "rent";
    bounds.features.forEach(function (f, i) {
      var x = lastMap && lastMap.by[f.properties.geoid], cat = x ? x[k + "Cat"] : null;
      f.id = i; f.properties.color = cat ? catColor(cat) : null; f.properties.cat = cat || "";
    });
    return bounds;
  }
  function schoolPoint() {
    var s = lastMap && lastMap.c.school;
    return { type: "FeatureCollection", features: s && has(s.lat) ? [{ type: "Feature", geometry: { type: "Point", coordinates: [s.lon, s.lat] }, properties: { label: s.name } }] : [] };
  }
  function labels() {
    if (labelPts) return labelPts;
    labelPts = { type: "FeatureCollection", features: bounds.features.map(function (f) {
      var ll = D.stu.towns[f.properties.geoid];
      return { type: "Feature", geometry: { type: "Point", coordinates: ll ? [ll[1], ll[0]] : [0, 0] }, properties: { label: f.properties.label || "" } };
    }) };
    return labelPts;
  }
  function addLayers() {
    if (!bounds || !lastMap) return;
    if (map.getSource("munis")) { mapReady = true; paintMap(); return; }
    var dark = isDark(), firstLabel = (map.getStyle().layers.find(function (l) { return l.type === "symbol"; }) || {}).id;
    map.addSource("munis", { type: "geojson", data: features() });
    map.addLayer({ id: "muni-fill", type: "fill", source: "munis",
      paint: { "fill-color": ["coalesce", ["get", "color"], nodata()],
               "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6, 0.78, 9, 0.62, 11, 0.42, 13, 0.28, 15, 0.2] } }, firstLabel);
    map.addLayer({ id: "muni-line", type: "line", source: "munis",
      paint: { "line-color": dark ? "#0a0d13" : "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.35, 11, 1.2] } }, firstLabel);
    map.addLayer({ id: "muni-hover", type: "line", source: "munis",
      paint: { "line-color": dark ? "#ffffff" : "#0b0f19", "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 1.6, 0] } });
    map.addLayer({ id: "muni-sel", type: "line", source: "munis", filter: ["==", ["get", "geoid"], S.open || ""],
      paint: { "line-color": dark ? "#ffffff" : "#0b0f19", "line-width": 2.6 } });
    map.addSource("muni-pts", { type: "geojson", data: labels() });
    map.addLayer({ id: "muni-labels", type: "symbol", source: "muni-pts", minzoom: 8.5,
      layout: { "text-field": ["get", "label"], "text-font": ["DIN Pro Medium", "Arial Unicode MS Regular"],
                "text-size": ["interpolate", ["linear"], ["zoom"], 8.5, 10.5, 11, 13, 14, 15], "text-max-width": 7, "text-padding": 4 },
      paint: { "text-color": dark ? "#f2f4f8" : "#141a26", "text-halo-color": dark ? "rgba(10,13,19,.9)" : "rgba(255,255,255,.95)", "text-halo-width": 1.6 } });
    ["settlement-minor-label", "settlement-major-label"].forEach(function (id) {
      if (!map.getLayer(id)) return;
      var f = map.getFilter(id), notNJ = ["step", ["zoom"], true, 8.5, ["!=", ["get", "iso_3166_2"], "US-NJ"]];
      try { map.setFilter(id, f ? ["all", f, notNJ] : notNJ); } catch (e) { /* keep the base style */ }
    });
    map.addSource("school", { type: "geojson", data: schoolPoint() });
    map.addLayer({ id: "school-dot", type: "circle", source: "school",
      paint: { "circle-radius": 7, "circle-color": dark ? "#ffffff" : "#0b0f19", "circle-stroke-width": 3, "circle-stroke-color": dark ? "#0b0f19" : "#ffffff" } });
    map.addLayer({ id: "school-label", type: "symbol", source: "school",
      layout: { "text-field": ["get", "label"], "text-font": ["DIN Pro Bold", "Arial Unicode MS Bold"], "text-size": 12.5, "text-offset": [0, 1.3], "text-anchor": "top", "text-max-width": 10 },
      paint: { "text-color": dark ? "#ffffff" : "#0b0f19", "text-halo-color": dark ? "rgba(10,13,19,.95)" : "rgba(255,255,255,.98)", "text-halo-width": 2 } });
    mapReady = true;
  }
  function paintMap() {
    if (!mapReady || !map.getSource("munis")) return;
    map.getSource("munis").setData(features());
    map.getSource("school").setData(schoolPoint());
    map.setPaintProperty("muni-fill", "fill-color", ["coalesce", ["get", "color"], nodata()]);
    map.setFilter("muni-sel", ["==", ["get", "geoid"], S.open || ""]);
  }
  function renderLegend() {
    if (!lastMap) return;
    var own = S.tab === "own", cnt = own ? lastMap.co : lastMap.cr, total = D.towns.length, nd = total - cnt.n;
    $("stu-legend").innerHTML = "<h3>Could you afford " + (own ? "to own? (" + S.dp + "% down)" : "the rent?") + "</h3>" +
      '<div class="cats">' + ["afford", "stretch", "reach"].map(function (cat) {
        return '<div><i style="background:' + catColor(cat) + '"></i>' + CAT[cat] + ' <span class="lc">' + cnt[cat] + "</span></div>";
      }).join("") + "</div>" + (nd ? '<div class="nd"><i aria-hidden="true"></i>Not enough data (' + nd + ")</div>" : "") +
      '<p class="note">Housing cost as a share of your income: 30% or less, 30–50%, over 50% ' + src("hud") + ". Dot = your school.</p>";
  }
  function wireMap() {
    var tip = $("stu-tip");
    map.on("mousemove", "muni-fill", function (e) {
      var f = e.features && e.features[0]; if (!f || !lastMap) return;
      map.getCanvas().style.cursor = "pointer";
      if (hoverId !== null && hoverId !== f.id) map.setFeatureState({ source: "munis", id: hoverId }, { hover: false });
      hoverId = f.id; map.setFeatureState({ source: "munis", id: hoverId }, { hover: true });
      var x = lastMap.by[f.properties.geoid]; if (!x) return;
      var k = S.tab === "own" ? "own" : "rent", cat = x[k + "Cat"];
      tip.innerHTML = "<b>" + esc(x.t.name) + "</b><span>" + esc(x.t.county) + " County" + (has(x.mi) ? " · " + Math.round(x.mi) + " mi from campus" : "") + "</span>" +
        (cat ? "<span class='tv'><i class='dot' style='background:" + catColor(cat) + "'></i>" + (k === "own" ? "Owning" : "Rent") + ": <b>" + mo(x[k]) + "/mo</b> · " + pct(x[k + "Share"]) + " of income</span><span>" + CAT[cat] + "</span>"
             : "<span>Not enough data</span>");
      tip.style.display = "block";
      var cw = map.getCanvas().clientWidth, ch = map.getCanvas().clientHeight, px = e.point.x + 14, py = e.point.y + 14;
      if (px + tip.offsetWidth > cw - 8) px = e.point.x - tip.offsetWidth - 14;
      if (py + tip.offsetHeight > ch - 8) py = e.point.y - tip.offsetHeight - 14;
      tip.style.left = px + "px"; tip.style.top = py + "px";
    });
    map.on("mouseleave", "muni-fill", function () {
      map.getCanvas().style.cursor = "";
      if (hoverId !== null) map.setFeatureState({ source: "munis", id: hoverId }, { hover: false });
      hoverId = null; tip.style.display = "none";
    });
    map.on("click", "muni-fill", function (e) {
      var f = e.features && e.features[0], x = f && lastMap && lastMap.by[f.properties.geoid]; if (!x) return;
      var cat = x[(S.tab === "own" ? "own" : "rent") + "Cat"];
      S.open = x.t.geoid; if (cat) S.showAll[cat] = true; if (S.county && S.county !== x.t.county) S.county = "";
      render();
      var row = document.querySelector('[data-town="' + x.t.geoid + '"]');
      if (row) { row.scrollIntoView({ behavior: "smooth", block: "center" }); row.focus({ preventScroll: true }); }
    });
  }

  // ------------------------------------------------------------------ events and address
  function wire() {
    var q = $("school-q");
    q.addEventListener("input", function () { openList(q.value); });
    q.addEventListener("focus", function () { q.select(); openList(NAME_TO_ID[q.value.toLowerCase()] ? "" : q.value); });
    q.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { if ($("school-list").hidden) openList(q.value); else moveActive(1); e.preventDefault(); }
      else if (e.key === "ArrowUp") { moveActive(-1); e.preventDefault(); }
      else if (e.key === "Enter") { if (!$("school-list").hidden && active >= 0) { pickSchool(hits[active].unitid); e.preventDefault(); } }
      else if (e.key === "Escape") { closeList(); }
    });
    $("school-list").addEventListener("mousedown", function (e) { var li = e.target.closest("[data-id]"); if (li) { e.preventDefault(); pickSchool(li.dataset.id); } });
    document.addEventListener("click", function (e) { if (!e.target.closest(".combo")) { closeList(); if (S.unitid && !NAME_TO_ID[q.value.toLowerCase()]) q.value = SCHOOL[S.unitid].name + " (" + SCHOOL[S.unitid].city + ")"; } });
    $("prog").addEventListener("change", function () { S.prog = $("prog").value; S.open = null; render(); });
    document.querySelectorAll("[data-hz]").forEach(function (b) {
      b.addEventListener("click", function () { S.hz = Number(b.dataset.hz); document.querySelectorAll("[data-hz]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); fillPrograms(); render(); });
    });
    $("own-on").addEventListener("change", function () { $("own-row").hidden = !$("own-on").checked; S.own = $("own-on").checked && $("own-sal").value ? Number($("own-sal").value) : null; render(); if ($("own-on").checked) $("own-sal").focus(); });
    $("own-sal").addEventListener("input", function () { var v = Number($("own-sal").value); S.own = $("own-on").checked && v > 0 ? v : null; render(); });
    document.querySelectorAll('input[name="dp"]').forEach(function (r) {
      r.addEventListener("change", function () { S.dpMode = r.value; S.dp = S.dpMode === "std" ? 20 : clampDp($("dp-n").value); render(); });
    });
    $("dp-n").addEventListener("input", function () { if (S.dpMode === "custom") { S.dp = clampDp($("dp-n").value); render(); } });
    $("loan-on").addEventListener("change", function () { S.loans = $("loan-on").checked; render(); });
    $("main").addEventListener("click", function (e) {
      var tb = e.target.closest("[data-tab]"); if (tb) { S.tab = tb.dataset.tab; S.showAll = {}; render(); return; }
      var mb = e.target.closest("[data-more]"); if (mb) { S.showAll[mb.dataset.more] = true; render(); return; }
      var tw = e.target.closest("[data-town]"); if (tw) { S.open = S.open === tw.dataset.town ? null : tw.dataset.town; render(); var f = document.querySelector('[data-town="' + tw.dataset.town + '"]'); if (f) f.focus({ preventScroll: true }); }
    });
    $("stu-reset").addEventListener("click", function () { if (map) map.fitBounds(NJ_BOUNDS, { padding: 24, duration: 700 }); });
    var tb = $("theme-btn");
    if (tb) tb.addEventListener("click", function () { setTimeout(function () { if (map) { mapReady = false; styleOk = false; map.setStyle(styleUrl()); } if (lastMap) renderLegend(); }, 0); });
    $("main").addEventListener("change", function (e) {
      if (e.target.id === "sort") { S.sort = e.target.value; render(); }
      if (e.target.id === "county") { S.county = e.target.value; S.showAll = {}; render(); }
    });
  }
  function clampDp(v) { v = Number(v); return isNaN(v) ? 20 : Math.max(0, Math.min(100, v)); }
  function writeHash() {
    var p = [];
    if (S.unitid) p.push("school=" + S.unitid);
    if (S.prog) p.push("major=" + S.prog);
    if (S.hz === 4) p.push("years=4");
    if (S.dp !== 20) p.push("down=" + S.dp);
    if (!S.loans) p.push("loans=0");
    if (has(S.own)) p.push("salary=" + S.own);
    if (S.tab === "own") p.push("view=own");
    var h = p.length ? "#" + p.join("&") : "";
    if (location.hash !== h) history.replaceState(null, "", h || location.pathname);
  }
  function readHash() {
    var p = {}; location.hash.replace(/^#/, "").split("&").forEach(function (kv) { var a = kv.split("="); if (a[0]) p[a[0]] = decodeURIComponent(a[1] || ""); });
    if (p.school && SCHOOL[Number(p.school)]) { S.unitid = Number(p.school); $("school-q").value = SCHOOL[S.unitid].name + " (" + SCHOOL[S.unitid].city + ")"; }
    if (p.major) S.prog = p.major;
    if (p.years === "4") { S.hz = 4; document.querySelectorAll("[data-hz]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.dataset.hz === "4")); }); }
    if (p.down && !isNaN(Number(p.down)) && Number(p.down) !== 20) { S.dp = clampDp(p.down); S.dpMode = "custom"; $("dp-n").value = S.dp; document.querySelector('input[name="dp"][value="custom"]').checked = true; }
    if (p.loans === "0") { S.loans = false; $("loan-on").checked = false; }
    if (p.salary && Number(p.salary) > 0) { S.own = Number(p.salary); $("own-on").checked = true; $("own-row").hidden = false; $("own-sal").value = S.own; }
    if (p.view === "own") S.tab = "own";
    fillPrograms();
  }
})();
