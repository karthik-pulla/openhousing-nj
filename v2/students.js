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

  function fillSchools() {
    var list = Object.keys(SCHOOL).map(function (k) { return SCHOOL[k]; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    $("n-schools").textContent = list.length;
    $("school-list").innerHTML = list.map(function (s) {
      var label = s.name + " (" + s.city + ")"; NAME_TO_ID[label.toLowerCase()] = s.unitid; NAME_TO_ID[s.name.toLowerCase()] = NAME_TO_ID[s.name.toLowerCase()] || s.unitid;
      return '<option value="' + esc(label) + '"></option>';
    }).join("");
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
    if (!c) { out.innerHTML = '<p class="muted stu-empty">Choose your school to see your results.</p>'; $("loan-help").textContent = ""; writeHash(); return; }
    var la = c.loanAvail;
    $("loan-help").innerHTML = la ? "Typical federal loan payment: " + mo(la.m) + " a month on a 10-year plan (median debt " + money(la.d) + (la.from === "program" ? ", this major" : ", all graduates of this school") + ") " + src("scorecard") + ". Private loans aren’t included."
      : "The College Scorecard reports no loan figure here.";
    if (!has(c.salary)) { out.innerHTML = '<p class="muted stu-empty">The College Scorecard doesn’t report earnings for this school. Tick "Use my own salary" to enter one.</p>'; writeHash(); return; }

    var pay = TaxCalc.paycheck(c.salary, D.stu.tax), gm = c.salary / 12, A = D.stu.tax.affordability;
    var list = D.towns.map(function (t) { return townCalc(t, c, pay); });
    var counts = function (k) { var o = { afford: 0, stretch: 0, reach: 0, n: 0 }; list.forEach(function (x) { var v = x[k]; if (v) { o[v]++; o.n++; } }); return o; };
    var cr = counts("rentCat"), co = counts("ownCat");
    var rate = D.towns[0].mortgage_rate_pct;

    var html = '<section class="stu-sum"><h2>Your summary</h2>' + summary(c, pay, cr, co, rate) + "</section>";
    html += '<div class="stu-grid">' + paycard(c, pay) + budgetcard(c, pay, gm, A) + "</div>";
    html += townsSection(list, c, cr, co);
    out.innerHTML = html;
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
    return '<section class="stu-towns"><h2>Where you could live</h2>' + tabs + ctrls +
      '<p class="help">' + (k === "own" ? "Monthly cost of owning the typical home: mortgage with " + S.dp + "% down plus the average property tax bill " + src("tax") + ". Insurance and mortgage insurance aren’t included."
        : "Median monthly rent, including utilities " + src("acs") + ".") + (noData ? " " + noData + " towns have no Census figure and are left out." : "") + " Select a town for its trend and details.</p>" +
      '<div class="tgs">' + groups + "</div></section>";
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

  // ------------------------------------------------------------------ events and address
  function setSchoolFromInput() {
    var v = $("school-q").value.trim().toLowerCase(), id = NAME_TO_ID[v];
    if (!id) {                                               // unique partial match
      var m = Object.keys(SCHOOL).filter(function (k) { return SCHOOL[k].name.toLowerCase().indexOf(v) >= 0; });
      if (v.length >= 3 && m.length === 1) id = Number(m[0]);
    }
    if (id && id !== S.unitid) { S.unitid = id; S.prog = ""; S.open = null; S.showAll = {}; $("school-q").value = SCHOOL[id].name + " (" + SCHOOL[id].city + ")"; fillPrograms(); render(); }
  }
  function wire() {
    $("school-q").addEventListener("change", setSchoolFromInput);
    $("school-q").addEventListener("input", function () { var v = $("school-q").value.toLowerCase(); if (NAME_TO_ID[v]) setSchoolFromInput(); });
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
    $("stu-results").addEventListener("click", function (e) {
      var tb = e.target.closest("[data-tab]"); if (tb) { S.tab = tb.dataset.tab; S.showAll = {}; render(); return; }
      var mb = e.target.closest("[data-more]"); if (mb) { S.showAll[mb.dataset.more] = true; render(); return; }
      var tw = e.target.closest("[data-town]"); if (tw) { S.open = S.open === tw.dataset.town ? null : tw.dataset.town; render(); var f = document.querySelector('[data-town="' + tw.dataset.town + '"]'); if (f) f.focus({ preventScroll: true }); }
    });
    $("stu-results").addEventListener("change", function (e) {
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
