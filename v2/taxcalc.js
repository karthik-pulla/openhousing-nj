/* Paycheck and housing math for the college-graduate calculator.
   Mirrors pipeline/students.py (tests/test_students.py checks both agree).
   Single filer who lives and works in New Jersey; wages only; standard deduction;
   no pre-tax deductions. Rules come from data/static/taxes/tax_rules_<year>.json. */
(function (root) {
  "use strict";
  function bracketTax(taxable, brackets) {
    taxable = Math.max(0, taxable);
    var tax = 0;
    for (var i = 0; i < brackets.length; i++) {
      var lo = brackets[i][0], rate = brackets[i][1], hi = i + 1 < brackets.length ? brackets[i + 1][0] : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * rate;
    }
    return tax;
  }
  function paycheck(gross, R) {
    var f = R.federal_income_tax, ss = R.social_security, mc = R.medicare, nj = R.nj_income_tax, pr = R.nj_payroll;
    var o = {
      gross: gross,
      federal_income_tax: bracketTax(gross - f.standard_deduction, f.brackets),
      social_security: Math.min(gross, ss.wage_base) * ss.rate,
      medicare: gross * mc.rate + Math.max(0, gross - mc.additional_threshold) * mc.additional_rate,
      nj_income_tax: bracketTax(gross - nj.personal_exemption, nj.brackets),
      nj_payroll: Math.min(gross, pr.ui_wf_wage_base) * pr.ui_wf_rate + Math.min(gross, pr.di_fli_wage_base) * pr.di_fli_rate
    };
    o.take_home = gross - o.federal_income_tax - o.social_security - o.medicare - o.nj_income_tax - o.nj_payroll;
    return o;
  }
  /* Yearly principal and interest: 12 x L x i / (1 - (1 + i)^-n). */
  function mortgageYearly(price, ratePct, downPct, years) {
    var loan = price * (1 - downPct / 100), i = ratePct / 100 / 12, n = 12 * years;
    return i === 0 ? 12 * loan / n : 12 * loan * i / (1 - Math.pow(1 + i, -n));
  }
  /* HUD: above 30% of income = cost burdened; above 50% = severely cost burdened. */
  function category(share, A) {
    if (share === null || share === undefined || isNaN(share)) return null;
    return share <= A.cost_burden ? "afford" : share <= A.severe_cost_burden ? "stretch" : "reach";
  }
  var api = { bracketTax: bracketTax, paycheck: paycheck, mortgageYearly: mortgageYearly, category: category };
  if (typeof module === "object" && module.exports) module.exports = api; else root.TaxCalc = api;
})(typeof self !== "undefined" ? self : this);
