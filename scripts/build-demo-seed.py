"""Builds src/demo/seed-data.json for the demo (GitHub Pages) build.

Reads only the course data the live app was seeded from: Doc07 rules, eligibility lists,
the periodic_review rows of the review customers below, and the 2025 baseline totals by document
(the same counts as get_staff_insights in the live database). Everything else in the demo
(profiles, names, tickets) is sample data written in src/demo/seed.ts.

Usage: python scripts/build-demo-seed.py <path to the Ghaf_Agent9 data folder>
"""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

REVIEW_IDS = {
    "CU-00442", "CU-00435", "CU-01441", "CU-00436",  # can sign in
    # More customers for the staff desk: each one really has documents to send in periodic_review.
    "CU-00438", "CU-00440", "CU-00443", "CU-00447", "CU-00462", "CU-00865", "CU-00874", "CU-01432",
}
IMPORTED = "2026-12-01T00:00:00Z"


def rows(path: Path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def blank_to_none(row: dict) -> dict:
    return {k: (v if v != "" else None) for k, v in row.items()}


def baseline(data: Path) -> list[dict]:
    """One row of totals per document, and one for all documents (document_code ''). No customer rows."""
    reviews = rows(data / "04_Data_Core" / "periodic_review.csv")
    requests = rows(data / "04_Data_Core" / "document_requests.csv")
    register = rows(data / "04_Data_Core" / "document_register.csv")
    sent = {r["application_id"] for r in rows(data / "05_Data_Lookups" / "applications.csv") if r["application_status"] == "Sent"}
    out = []
    for code in ["", *sorted({r["document_code"] for r in register} | {r["document_code"] for r in reviews})]:
        of = lambda items: [r for r in items if not code or r["document_code"] == code]
        apps = sent if not code else sent & {r["application_id"] for r in of(register)}
        rev, req, reg = of(reviews), of(requests), of(register)
        out.append({
            "document_code": code,
            "held_n": sum(r["held_still_valid_and_current_at_review"] == "Yes" and r["on_ghaf_review_request_list"] == "Yes" for r in rev), "held_d": len(rev),
            "asked_n": len({r["application_id"] for r in req} & apps), "asked_d": len(apps),
            "agreement_n": sum(r["check_result"] == "Accepted" for r in reg), "agreement_d": len(reg),
            "requests": len(req), "reasons": dict(sorted(Counter(r["reason"] for r in req).items())),
        })
    return out


def main(data: Path) -> None:
    rules_file = data / "02_Policies_InEffect" / "_required_documents_rules_Doc07.csv"
    out = {
        "document_rules": [
            {**blank_to_none(r), "imported_at": IMPORTED, "source_file": rules_file.name}
            for r in rows(rules_file)
        ],
        "eligibility_countries": [
            {**blank_to_none(r), "imported_at": IMPORTED, "source_file": "eligibility_countries.csv"}
            for r in rows(data / "05_Data_Lookups" / "eligibility_countries.csv")
        ],
        "eligibility_industries": [
            {**blank_to_none(r), "imported_at": IMPORTED, "source_file": "eligibility_industries.csv"}
            for r in rows(data / "05_Data_Lookups" / "eligibility_industries.csv")
        ],
        "periodic_review": [
            {**blank_to_none(r), "imported_at": IMPORTED, "source_file": "periodic_review.csv"}
            for r in rows(data / "04_Data_Core" / "periodic_review.csv")
            if r["customer_id"] in REVIEW_IDS
        ],
        "insights_baseline": baseline(data),
    }
    target = Path(__file__).resolve().parent.parent / "src" / "demo" / "seed-data.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(target, {k: len(v) for k, v in out.items()})


if __name__ == "__main__":
    main(Path(sys.argv[1]))
