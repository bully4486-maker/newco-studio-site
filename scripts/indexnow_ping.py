#!/usr/bin/env python3
"""POST the URLs in sitemap.xml to the IndexNow API.

Standard library only. This script is not run in CI and not run by the
site build. Run it by hand after the key file and sitemap are published:

    python3 scripts/indexnow_ping.py

Pass --dry-run to print the JSON body and skip the request.
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HOST = "studio.newcopacks.co.uk"
ENDPOINT = "https://api.indexnow.org/indexnow"
SITEMAP_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
ROOT = Path(__file__).resolve().parents[1]
KEY_FILE = ROOT / "d11cd328db82b8a17f1e6f13d7852d41.txt"


def sitemap_urls(path: Path) -> list[str]:
    tree = ET.parse(path)
    urls = []
    for loc in tree.findall(".//sm:loc", SITEMAP_NS):
        if loc.text and loc.text.strip():
            urls.append(loc.text.strip())
    return urls


def load_key(path: Path) -> str:
    key = path.read_text(encoding="utf-8").strip()
    if key != path.stem:
        raise SystemExit(f"{path.name} must contain only the key {path.stem}.")
    return key


def build_payload(key: str, urls: list[str]) -> dict:
    return {
        "host": HOST,
        "key": key,
        "keyLocation": f"https://{HOST}/{key}.txt",
        "urlList": urls,
    }


def post(payload: dict) -> tuple[int, str]:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        ENDPOINT,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read().decode("utf-8", errors="replace")
            return response.status, body
    except urllib.error.HTTPError as error:
        body = error.read().decode("utf-8", errors="replace")
        return error.code, body


def main(argv: list[str]) -> int:
    urls = sitemap_urls(ROOT / "sitemap.xml")
    if not urls:
        print("No URLs in sitemap.xml", file=sys.stderr)
        return 1
    payload = build_payload(load_key(KEY_FILE), urls)
    if "--dry-run" in argv:
        print(json.dumps(payload, indent=2))
        return 0
    status, body = post(payload)
    print(status)
    if body:
        print(body)
    return 0 if 200 <= status < 300 else 1


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
