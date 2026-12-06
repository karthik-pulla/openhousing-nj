"""U.S. Department of Education College Scorecard: earnings and debt of graduates
of every New Jersey school that takes federal student aid.

Used only by the college-graduate calculator (v2/students.html); nothing here
enters the town scores.

Two tables:
  scorecard_schools   one row per NJ institution (Scorecard UNITID), with the
                      school-wide median earnings 1 and 4 years after completing
                      and the median debt of completers (and its 10-year monthly payment)
  scorecard_programs  one row per school x field of study (4-digit CIP) x credential
                      level, with that program's median earnings 1 and 4 years after
                      completing and median Stafford + Grad PLUS debt (and payment)

Definitions and cohorts come from the Scorecard data dictionary, downloaded on each
run so the published "data period" text always matches the release:
  * Earnings: median earnings of graduates who received federal aid and are working
    and not enrolled, from Treasury tax records, inflation adjusted by the Department
    of Education. Suppressed (missing) when too few graduates.
  * Debt: federal loans only (NSLDS); private loans are not included.

API key: SCORECARD_API_KEY (free from api.data.gov). Without one the public
DEMO_KEY is used (low rate limit: fine for a monthly run of two requests).
Terms: U.S. government data, public domain.
"""
from __future__ import annotations

import json
import os
import re

import pandas as pd
import requests

from ..common import download, load_env, log
from .base import FetchResult

API = "https://api.data.gov/ed/collegescorecard/v1/schools"
DICTIONARY = "https://collegescorecard.ed.gov/files/CollegeScorecardDataDictionary.xlsx"
DATA_PAGE = "https://collegescorecard.ed.gov/data/"
ATTRIBUTION = "Source: U.S. Department of Education, College Scorecard (collegescorecard.ed.gov)."
P = "latest.programs.cip_4_digit"
SCHOOL_FIELDS = {
    "id": "unitid", "school.name": "name", "school.city": "city", "school.zip": "zip",
    "school.school_url": "school_url", "school.ownership": "ownership",
    "school.degrees_awarded.predominant": "predominant_degree", "school.degrees_awarded.highest": "highest_degree",
    "location.lat": "lat", "location.lon": "lon",
    "latest.earnings.1_yr_after_completion.median": "earn_1yr",
    "latest.earnings.1_yr_after_completion.working_not_enrolled.overall_count": "earn_1yr_n",
    "latest.earnings.4_yrs_after_completion.median": "earn_4yr",
    "latest.earnings.4_yrs_after_completion.working_not_enrolled.overall_count": "earn_4yr_n",
    "latest.aid.median_debt.completers.overall": "debt_median",
    "latest.aid.median_debt.completers.monthly_payments": "debt_monthly",
}
PROGRAM_FIELDS = ["code", "title", "credential.level", "credential.title",
                  "earnings.1_yr.overall_median_earnings", "earnings.1_yr.working_not_enrolled.overall_count",
                  "earnings.4_yr.overall_median_earnings", "earnings.4_yr.working_not_enrolled.overall_count",
                  "debt.staff_grad_plus.all.eval_inst.median", "debt.staff_grad_plus.all.eval_inst.median_payment"]
OWNERSHIP = {1: "Public", 2: "Private nonprofit", 3: "Private for-profit"}
# Dictionary variables whose cohort text becomes the published data period.
COHORT_VARS = {"school_earn_1yr": ("Most_Recent_Inst_Cohort_Map", "MD_EARN_WNE_1YR"),
               "school_earn_4yr": ("Most_Recent_Inst_Cohort_Map", "MD_EARN_WNE_4YR"),
               "school_debt": ("Most_Recent_Inst_Cohort_Map", "GRAD_DEBT_MDN"),
               "program_earn_1yr": ("FieldOfStudy_Cohort_Map", "EARN_MDN_1YR"),
               "program_earn_4yr": ("FieldOfStudy_Cohort_Map", "EARN_MDN_4YR"),
               "program_debt": ("FieldOfStudy_Cohort_Map", "DEBT_ALL_STGP_EVAL_MDN")}


def _get(d: dict, dotted: str):
    for part in dotted.split("."):
        if not isinstance(d, dict):
            return None
        d = d.get(part)
    return d


def _num(v):
    return None if v is None else float(v)


def _api_key() -> str:
    load_env()
    key = os.environ.get("SCORECARD_API_KEY", "").strip()
    if not key:
        log.warning("SCORECARD_API_KEY not set; using api.data.gov DEMO_KEY (rate-limited)")
        key = "DEMO_KEY"
    return key


def _fetch_pages() -> list[dict]:
    fields = ",".join(list(SCHOOL_FIELDS) + [f"{P}.{f}" for f in PROGRAM_FIELDS])
    out, page = [], 0
    while True:
        params = {"api_key": _api_key(), "school.state": "NJ", "school.operating": 1,
                  "per_page": 100, "page": page, "fields": fields}
        path = download("scorecard", f"nj_schools_p{page}.json", API, params=params, timeout=180)
        d = json.loads(path.read_text())
        if "results" not in d:
            path.unlink(missing_ok=True)                    # don't cache an error response
            raise RuntimeError(f"College Scorecard API error: {str(d)[:300]}")
        out += d["results"]
        total = d["metadata"]["total"]
        if len(out) >= total or not d["results"]:
            return out
        page += 1


def _vintages() -> dict:
    path = download("scorecard", "CollegeScorecardDataDictionary.xlsx", DICTIONARY, reuse_if_unchanged=True)
    xl = pd.ExcelFile(path)
    sheets = {s: pd.read_excel(xl, s) for s in {s for s, _ in COHORT_VARS.values()}}
    out = {}
    for k, (sheet, var) in COHORT_VARS.items():
        df = sheets[sheet]
        r = df[df.iloc[:, 0] == var]
        out[k] = str(r.iloc[0, -1 if sheet.startswith("FieldOfStudy") else 1]) if len(r) else None
    return out


def _release_date() -> str | None:
    try:
        html = requests.get(DATA_PAGE, timeout=60).text
        m = re.search(r"last updated\s*(?:<[^>]+>\s*)*([A-Z][a-z]+ \d{1,2}, \d{4})", html)
        return m.group(1) if m else None
    except requests.RequestException as e:
        log.warning("could not read the Scorecard release date: %s", e)
        return None


def fetch() -> list[FetchResult]:
    results = _fetch_pages()
    schools, programs = [], []
    for r in results:
        s = {col: r.get(api) for api, col in SCHOOL_FIELDS.items()}
        s["ownership"] = OWNERSHIP.get(s["ownership"], None)
        url = (s["school_url"] or "").strip()
        s["school_url"] = (url if url.startswith("http") else "https://" + url) if url else None
        s["scorecard_url"] = f"https://collegescorecard.ed.gov/school/?{s['unitid']}"
        schools.append(s)
        for p in r.get(P) or []:
            programs.append({
                "unitid": s["unitid"], "cip4": str(p.get("code") or "").zfill(4),
                "program": re.sub(r"\.\s*$", "", (p.get("title") or "").strip()),
                "credential_level": _get(p, "credential.level"), "credential": _get(p, "credential.title"),
                "earn_1yr": _num(_get(p, "earnings.1_yr.overall_median_earnings")),
                "earn_1yr_n": _num(_get(p, "earnings.1_yr.working_not_enrolled.overall_count")),
                "earn_4yr": _num(_get(p, "earnings.4_yr.overall_median_earnings")),
                "earn_4yr_n": _num(_get(p, "earnings.4_yr.working_not_enrolled.overall_count")),
                "debt_median": _num(_get(p, "debt.staff_grad_plus.all.eval_inst.median")),
                "debt_monthly": _num(_get(p, "debt.staff_grad_plus.all.eval_inst.median_payment")),
            })
    sdf = pd.DataFrame(schools).sort_values("name").reset_index(drop=True)
    pdf = pd.DataFrame(programs)
    pdf = pdf.drop_duplicates(["unitid", "cip4", "credential_level"]).sort_values(
        ["unitid", "credential_level", "program"]).reset_index(drop=True)
    if len(sdf) < 100:
        raise RuntimeError(f"College Scorecard returned only {len(sdf)} NJ institutions (expected 100+)")
    vint, released = _vintages(), _release_date()
    vintage = f"College Scorecard data updated {released}" if released else "College Scorecard, most recent release"
    common = dict(vintage=vintage, source="U.S. Department of Education, College Scorecard",
                  url="https://collegescorecard.ed.gov/data/", attribution=ATTRIBUTION,
                  extra={"cohorts": vint, "released": released, "api": API})
    log.info("Scorecard: %d NJ institutions, %d programs (%d with 1-year earnings)",
             len(sdf), len(pdf), int(pdf.earn_1yr.notna().sum()))
    return [
        FetchResult("scorecard_schools", sdf, "unitid",
                    notes=["Earnings: median of federally aided graduates working and not enrolled (Treasury records).",
                           "Debt: median federal loan debt of completers; private loans not included."], **common),
        FetchResult("scorecard_programs", pdf, "unitid_program",
                    notes=["One row per school, 4-digit CIP field of study and credential level.",
                           "Missing earnings mean the Scorecard suppressed them (too few graduates)."], **common),
    ]
