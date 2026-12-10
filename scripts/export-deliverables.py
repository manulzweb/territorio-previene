#!/usr/bin/env python3
"""Download the published edition's CSV exports from the existing API."""
import argparse
import csv
import http.cookiejar
import io
import json
import os
from pathlib import Path
import tempfile
import urllib.error
import urllib.request


def export(base_url, email, password, output):
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
    )
    base_url = base_url.rstrip("/")

    def request(path, body=None):
        headers = {"Origin": base_url}
        if body is not None:
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            f"{base_url}/api{path}", data=json.dumps(body).encode() if body is not None else None,
            headers=headers,
        )
        with opener.open(req, timeout=60) as response:
            return response.read()

    request("/auth/sign-in/email", {"email": email, "password": password})
    before = json.loads(request("/config"))
    if not before.get("publishedIngestionId"):
        raise ValueError("No published data edition is available.")

    files = {
        "risk-results.csv": (request("/results.csv"), {"id_inmueble", "puntaje", "nivel", "posicion"}),
        "prevention-plan.csv": (request("/plan.csv"), {"id_zona", "prioridad", "regla"}),
    }
    after = json.loads(request("/config"))
    for field in ("publishedIngestionId", "methodId"):
        if before.get(field) != after.get(field):
            raise ValueError("The published edition or risk profile changed during export. Retry.")
    for name, (content, headers) in files.items():
        rows = csv.DictReader(io.StringIO(content.decode("utf-8-sig")))
        if not headers.issubset(rows.fieldnames or []) or next(rows, None) is None:
            raise ValueError(f"{name} did not contain a complete CSV export.")

    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as staging:
        for name, (content, _) in files.items():
            (Path(staging) / name).write_bytes(content)
        for name in files:
            (Path(staging) / name).replace(output / name)
    print(f"Exported both CSV files for {before['methodId']} into {output}.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:3021")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "deliverables")
    args = parser.parse_args()
    try:
        export(args.url, os.getenv("ADMIN_EMAIL", "admin@demo.test"),
               os.getenv("ADMIN_PASSWORD", "previa-demo-2026"), args.output)
    except (OSError, ValueError, urllib.error.URLError) as error:
        parser.exit(1, f"Export failed: {error}\n")


if __name__ == "__main__":
    main()
