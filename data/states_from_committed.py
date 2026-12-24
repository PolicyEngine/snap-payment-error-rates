# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2", "openpyxl>=3.1"]
# ///
"""Rewrite src/data/states.json for the cost share that starts in FY2030.

A stand-in for data/pipeline.py, which needs the FY2024 QC public-use file
(qcfy2024_csv.zip, snapqcdata.net). It starts from the states.json committed
before the change, which already held the results without the delay, copies
those, joins the two bands at 10 percent and above, and works out the
sample-size scenarios' costs again from their rounded standard errors. A real
pipeline run replaces the output; only roundings should move.

    git show 54bd0f0:src/data/states.json > /tmp/states-before.json
    uv run data/states_from_committed.py /tmp/states-before.json
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pipeline import OUT, cost_views  # noqa: E402

KEEP = ["name", "abbrev", "series", "fy2025", "fy2024Per", "issuanceFY2025", "qc",
        "sePpt", "ci95", "share"]


def join_bands(probs: dict, flip: float, per: float) -> tuple[dict, float]:
    probs = dict(probs)
    top = round(probs.pop("b10to13_33") + probs.pop("gte13_33"), 4)
    probs["gte10"] = top
    return probs, round(1 - top, 4) if per >= 10 else flip


def convert(old: dict) -> dict:
    per, issuance = old["fy2025"]["per"], old["issuanceFY2025"]
    new = {key: old[key] for key in KEEP}
    new["binProbs"], new["flipProb"] = join_bands(old["binProbs"], old["flipProb"], per)
    new["pointCost"] = old["pointCostSteadyState"]
    new["expectedCost"] = old["expectedCostSteadyState"]
    new["sampleScenarios"] = []
    for row in old["sampleScenarios"]:
        probs, flip = join_bands(row["binProbs"], row["flipProb"], per)
        new["sampleScenarios"].append({
            "k": row["k"],
            "sePpt": row["sePpt"],
            "binProbs": probs,
            "expectedCost": round(cost_views(per, row["sePpt"], issuance)[2]),
            "flipProb": flip,
        })
    new["yoy"] = old["yoy"]
    return new


def main() -> None:
    old = json.loads(Path(sys.argv[1]).read_text())
    states = [convert(s) for s in old["states"]]
    meta = {}
    for key, value in old["meta"].items():
        if key == "delayRule":
            continue
        if key == "electionRule":
            meta["rateYearRule"] = (
                "From FY2030, each fiscal year uses the state's PER for the third "
                "preceding fiscal year, so the FY2027 PER sets the FY2030 share "
                "(7 U.S.C. 2013(a)(2)(B)(ii))."
            )
            continue
        meta[key] = value
    meta["generated"] = "2026-12-24"
    meta["statute"] += " and amended by H.R. 11270 §4102"
    national = {key: old["national"][key] for key in ("series", "fy2025", "issuanceFY2025")}
    national["totalPointCost"] = sum(s["pointCost"] for s in states)
    national["totalExpectedCost"] = sum(s["expectedCost"] for s in states)
    assert national["totalPointCost"] == old["national"]["totalPointCostSteadyState"]
    OUT.write_text(json.dumps({"meta": meta, "national": national, "states": states}, indent=1) + "\n")


if __name__ == "__main__":
    main()
