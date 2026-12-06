"""College-graduate calculator: tax math, JS/Python agreement, published data."""
import json
import shutil
import subprocess

import pytest

from pipeline.common import PUBLISHED, ROOT
from pipeline.students import bracket_tax, paycheck, tax_rules

R = tax_rules()


def test_federal_tax_hand_checked():
    # $60,000 wages: taxable 43,900 -> 10% of 12,400 + 12% of 31,500 = 1,240 + 3,780
    assert bracket_tax(60000 - R["federal_income_tax"]["standard_deduction"], R["federal_income_tax"]["brackets"]) == pytest.approx(5020)


def test_nj_tax_hand_checked():
    # $60,000 wages, $1,000 exemption -> 59,000 taxable: NJ Table A gives 59,000 x .05525 - 1,492.50
    assert bracket_tax(59000, R["nj_income_tax"]["brackets"]) == pytest.approx(59000 * 0.05525 - 1492.50)


def test_payroll_caps():
    p = paycheck(300000, R)
    assert p["social_security"] == pytest.approx(184500 * 0.062)
    assert p["medicare"] == pytest.approx(300000 * 0.0145 + 100000 * 0.009)
    assert p["nj_payroll"] == pytest.approx(44800 * 0.00425 + 171100 * 0.0042)
    assert paycheck(0, R)["take_home"] == 0


@pytest.mark.skipif(not shutil.which("node"), reason="node not installed")
def test_js_matches_python():
    salaries = [0, 18000, 35000, 52000, 75000, 110000, 210000, 700000]
    js = f"""
      const T = require({json.dumps(str(ROOT / 'v2' / 'taxcalc.js'))});
      const R = {json.dumps(R)};
      console.log(JSON.stringify({json.dumps(salaries)}.map(s => T.paycheck(s, R))));
    """
    out = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)
    for s, j in zip(salaries, out):
        py = paycheck(s, R)
        for k in py:
            assert j[k] == pytest.approx(py[k], abs=1e-6), (s, k)


def test_published_student_data():
    w = json.loads((PUBLISHED / "students.web.json").read_text())
    assert len(w["schools"]) >= 100 and len(w["towns"]) == 564
    ids = [s[0] for s in w["schools"]]
    assert len(ids) == len(set(ids))
    assert set(w["programs"]) <= {str(i) for i in ids}
    assert w["tax"]["tax_year"] == R["tax_year"]
    for k in ("federal_income_tax", "social_security", "medicare", "nj_income_tax", "nj_payroll", "affordability"):
        assert w["tax"][k]["url"].startswith("https://"), k
