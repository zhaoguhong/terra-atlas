#!/usr/bin/env python3
"""Apply reviewed Natural Earth names without changing any geometry.

Imported by data-build.py; may also repair the current generated region, lake and
gazetteer names without rebuilding unrelated geographic layers.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REVIEW = json.loads(Path(__file__).with_name("geographic-name-corrections.json").read_text())
CORRECTIONS = {entry["featureId"]: entry for entry in REVIEW["corrections"]}


def correct_feature_name(properties, original_name=None):
    """Use only an explicitly reviewed feature ID and matching original name."""
    correction = CORRECTIONS.get(properties.get("id"))
    if correction is None:
        return properties
    original = original_name or properties.get("sourceName")
    if original is None and correction["originalName"] in properties.get("aliases", []):
        original = correction["originalName"]
    if original != correction["originalName"]:
        raise ValueError(f"Unexpected original name for {properties['id']}: {original!r}")
    out = dict(properties)
    out.update(name=correction["name"], nameEn=correction["nameEn"],
               aliases=correction["aliases"], sourceName=original,
               nameCorrectionNote=correction["reason"])
    if correction.get("dropWikidataId") and out.get("wikidataId"):
        out["sourceWikidataId"] = out.pop("wikidataId")
    return out


def refresh_geographic_digests(*names):
    """Only refresh the output records rewritten by this processing step."""
    for name, mirror in [("sources.json", "data/geodata-sources.json"),
                         ("china-presentation-sources.json", "data/research/china-presentation-sources.json")]:
        path = ROOT / "public/data" / name
        if not path.exists():
            continue
        manifest = json.loads(path.read_text())
        for record in manifest.get("artifacts", manifest.get("outputs", [])):
            filename = Path(record["path"]).name
            if filename in names:
                data = (ROOT / "public/data" / filename).read_bytes()
                record["sha256"] = hashlib.sha256(data).hexdigest()
                if "size" in record:
                    record["size"] = len(data)
        encoded = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
        path.write_text(encoded)
        (ROOT / mirror).write_text(encoded)


def update_outputs():
    seen = set()
    layers = ["regions.geojson", "lakes.geojson"]
    for filename in layers:
        path = ROOT / "public/data" / filename
        layer = json.loads(path.read_text())
        for feature in layer["features"]:
            properties = feature["properties"]
            if properties["id"] in CORRECTIONS:
                feature["properties"] = correct_feature_name(properties)
                seen.add(properties["id"])
        path.write_text(json.dumps(layer, ensure_ascii=False, separators=(",", ":")) + "\n")
    if seen != set(CORRECTIONS):
        raise ValueError(f"Missing reviewed features: {set(CORRECTIONS) - seen}")
    gazetteer_path = ROOT / "public/data/gazetteer.json"
    gazetteer = json.loads(gazetteer_path.read_text())
    for properties in gazetteer:
        if properties["id"] in CORRECTIONS:
            corrected = correct_feature_name(properties)
            for key in ["name", "nameEn", "aliases"]:
                properties[key] = corrected[key]
    gazetteer_path.write_text(json.dumps(gazetteer, ensure_ascii=False, separators=(",", ":")) + "\n")
    for path in [ROOT / "data/research/geographic-name-review.json", ROOT / "public/data/geographic-name-review.json"]:
        path.write_text(json.dumps(REVIEW, ensure_ascii=False, indent=2) + "\n")
    refresh_geographic_digests(*layers, "gazetteer.json")
    print(f"Updated {len(seen)} reviewed Natural Earth feature names and gazetteer entries")


if __name__ == "__main__":
    update_outputs()
