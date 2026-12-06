"""College-graduate calculator data (v2/students.html).

Combines the College Scorecard tables (data/interim/scorecard_*) with the
hand-sourced tax rules (data/static/taxes/tax_rules_<year>.json) and town
centroids (for "distance from campus"), and writes:

  data/published/students.web.json           compact file the page reads
  data/published/college_earnings_schools.csv  one row per NJ school
  data/published/college_earnings_programs.csv one row per school x major x credential

The tax functions here mirror v2/taxcalc.js exactly; tests/test_students.py
checks that both give the same answers. Constraint, stated on the page and in
the methodology: a single filer who lives and works in New Jersey, with wages as
their only income, the standard deduction, and no pre-tax deductions.
"""
from __future__ import annotations

import json
import math

import pandas as pd

from .common import DATA, PUBLISHED, ROOT
from .fetchers.base import INTERIM

TAX_DIR = DATA / "static" / "taxes"
BOUNDARIES = ROOT / "v2" / "data" / "boundaries.geojson"


def tax_rules() -> dict:
    files = sorted(TAX_DIR.glob("tax_rules_*.json"))
    if not files:
        raise RuntimeError("no data/static/taxes/tax_rules_<year>.json")
    return json.loads(files[-1].read_text())


def bracket_tax(taxable: float, brackets: list) -> float:
    """Progressive tax: brackets = [[lower bound, rate], ...] ascending."""
    taxable = max(0.0, taxable)
    tax = 0.0
    for i, (lo, rate) in enumerate(brackets):
        hi = brackets[i + 1][0] if i + 1 < len(brackets) else math.inf
        if taxable > lo:
            tax += (min(taxable, hi) - lo) * rate
    return tax


def paycheck(gross: float, rules: dict) -> dict:
    f, ss, mc = rules["federal_income_tax"], rules["social_security"], rules["medicare"]
    nj, pr = rules["nj_income_tax"], rules["nj_payroll"]
    out = {
        "gross": gross,
        "federal_income_tax": bracket_tax(gross - f["standard_deduction"], f["brackets"]),
        "social_security": min(gross, ss["wage_base"]) * ss["rate"],
        "medicare": gross * mc["rate"] + max(0.0, gross - mc["additional_threshold"]) * mc["additional_rate"],
        "nj_income_tax": bracket_tax(gross - nj["personal_exemption"], nj["brackets"]),
        "nj_payroll": min(gross, pr["ui_wf_wage_base"]) * pr["ui_wf_rate"] + min(gross, pr["di_fli_wage_base"]) * pr["di_fli_rate"],
    }
    out["take_home"] = gross - sum(v for k, v in out.items() if k != "gross")
    return out


def _centroids() -> dict:
    """Area-weighted centroid of each town's largest polygon ring (shoelace formula)."""
    gj = json.loads(BOUNDARIES.read_text())
    out = {}
    for ft in gj["features"]:
        g = ft["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        best = None
        for poly in polys:
            ring = poly[0]
            a = cx = cy = 0.0
            for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
                c = x0 * y1 - x1 * y0
                a += c
                cx += (x0 + x1) * c
                cy += (y0 + y1) * c
            if a and (best is None or abs(a) > abs(best[0])):
                best = (a, cx / (3 * a), cy / (3 * a))
        if best:
            out[ft["properties"]["geoid"]] = [round(best[2], 5), round(best[1], 5)]
    return out


def _r(v, nd=0):
    return None if v is None or (isinstance(v, float) and math.isnan(v)) else (round(float(v), nd) if nd else int(round(float(v))))


def publish() -> dict:
    schools = pd.read_csv(INTERIM / "scorecard_schools.csv", dtype={"zip": str})
    progs = pd.read_csv(INTERIM / "scorecard_programs.csv", dtype={"cip4": str})
    meta = json.loads((INTERIM / "scorecard_schools.meta.json").read_text())
    rules = tax_rules()
    schools.to_csv(PUBLISHED / "college_earnings_schools.csv", index=False)
    progs.to_csv(PUBLISHED / "college_earnings_programs.csv", index=False)
    s_cols = ["unitid", "name", "city", "ownership", "predominant_degree", "lat", "lon",
              "earn_1yr", "earn_1yr_n", "earn_4yr", "earn_4yr_n", "debt_median", "debt_monthly", "school_url"]
    p_cols = ["cip4", "program", "credential_level", "credential", "earn_1yr", "earn_1yr_n", "earn_4yr", "earn_4yr_n",
              "debt_median", "debt_monthly"]
    by_school = {}
    for u, g in progs.groupby("unitid"):
        by_school[str(int(u))] = [[r.cip4, r.program, _r(r.credential_level), r.credential, _r(r.earn_1yr), _r(r.earn_1yr_n),
                                   _r(r.earn_4yr), _r(r.earn_4yr_n), _r(r.debt_median), _r(r.debt_monthly, 2)]
                                  for r in g.itertuples()]
    web = {
        "released": meta.get("released"), "vintage": meta["vintage"], "cohorts": meta.get("cohorts", {}),
        "fetched_at": meta.get("fetched_at"), "school_columns": s_cols, "program_columns": p_cols,
        "schools": [[_r(r.unitid), r.name, r.city, r.ownership, _r(r.predominant_degree), _r(r.lat, 5), _r(r.lon, 5),
                     _r(r.earn_1yr), _r(r.earn_1yr_n), _r(r.earn_4yr), _r(r.earn_4yr_n), _r(r.debt_median), _r(r.debt_monthly, 2),
                     r.school_url if isinstance(r.school_url, str) else None] for r in schools.itertuples()],
        "programs": by_school,
        "tax": rules,
        "towns": _centroids(),
    }
    (PUBLISHED / "students.web.json").write_text(json.dumps(web, separators=(",", ":")) + "\n")
    return {"schools": len(schools), "programs": len(progs), "tax_year": rules["tax_year"]}
