"""Check release coverage locally and optionally compare the published Download table."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.request import urlopen
from urllib.error import URLError
from http.client import HTTPException

ROOT = Path(__file__).resolve().parents[1]
URL = "https://soames.app/download/"
V = r"[0-9]+\.[0-9]+\.[0-9]+"
FEATURES = {"preview", "listing sitemaps", "idx", "idx heroes", "blog images"}


def readme_pairing(text):
    # Strip only balanced Markdown code spans.
    text = re.sub(r"`([^`]+)`", r"\1", text).lower()
    match = re.fullmatch(fr">= ({V}) with optima express; >= ({V}) otherwise", text)
    if match:
        return {"base": match[2], "optima express": match[1]}
    match = re.fullmatch(fr">= ({V})(?: \(([^:]+): >= ({V})\))?", text)
    if not match or (match[2] and match[2] not in FEATURES):
        raise ValueError(f"unknown README pairing {text!r}")
    result = {"base": match[1]}
    if match[2]:
        result[match[2]] = match[3]
    return result


def public_pairing(text):
    text = text.lower().replace("idx hero sections", "idx heroes")
    match = re.fullmatch(
        fr"({V})\+ with optima express, update the theme first\. otherwise ({V})\+\.?", text)
    if match:
        return {"base": match[2], "optima express": match[1]}
    match = re.fullmatch(fr"({V})\s*[–-]\s*({V})(?: recommended| for icon header)?", text)
    if match:
        return {"base": match[1], "maximum": match[2]}
    match = re.fullmatch(fr"({V})\+(?: for blog images)?\.?", text)
    if match:
        return {"base": match[1]}
    match = re.fullmatch(
        fr"({V})\+\. (.+?) requires? ({V})\+\.?(?: includes a draft access security fix\.)?", text)
    if match and match[2] in FEATURES:
        return {"base": match[1], match[2]: match[3]}
    raise ValueError(f"unknown public pairing {text!r}")


def add(rows, version, cell, parse):
    if not re.fullmatch(V, version) or version in rows:
        raise ValueError(f"invalid or duplicate plugin version {version!r}")
    try:
        rows[version] = parse(cell)
    except ValueError as error:
        raise ValueError(f"{version}: {error}") from error


def readme(markdown, plugin):
    headers = re.findall(r"^\s*\*\s*Version:\s*(\S+)[ \t]*$", plugin, re.M)
    if len(headers) != 1 or not re.fullmatch(V, headers[0]):
        raise ValueError("expected one valid plugin Version header")
    sections = markdown.split("### Compatibility with `soames-astro-theme`")
    if len(sections) != 2:
        raise ValueError("expected one README compatibility section")
    lines = sections[1].strip().splitlines()
    if lines[:2] != ["| Plugin | Astro theme (npm) | Notes |", "|---|---|---|"]:
        raise ValueError("missing README compatibility table header")
    rows = {}
    ended = False
    for line in lines[2:]:
        if line.startswith("#"):
            break
        if not line.startswith("|"):
            if not ended and line.strip():
                raise ValueError(f"malformed README row {line!r}")
            ended = True
            continue
        if ended:
            raise ValueError("unexpected row after the README table ended")
        cells = [c.strip() for c in line.split("|")]
        if len(cells) != 5 or cells[0] or cells[-1] or not all(cells[1:4]):
            raise ValueError(f"malformed README row {line!r}")
        version = re.sub(r"^`([^`]+)`$", r"\1", cells[1])
        add(rows, version, cells[2], readme_pairing)
    if headers[0] not in rows:
        raise ValueError(f"missing README row for plugin {headers[0]}")
    return rows


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.table = self.row = self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.table = []
        elif tag == "tr" and self.table is not None:
            self.row = []
        elif tag in ("th", "td") and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ("th", "td") and self.cell is not None:
            self.row.append(" ".join("".join(self.cell).split()))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            self.tables.append(self.table)
            self.table = None


def public(html):
    parser = Tables()
    parser.feed(html)
    parser.close()
    header = ["Soames plugin", "soames-astro-theme (npm)"]
    matches = [table for table in parser.tables if table and table[0] == header]
    if len(matches) != 1 or len(matches[0]) < 2:
        raise ValueError("expected one nonempty Download compatibility table")
    rows = {}
    for row in matches[0][1:]:
        if len(row) != 2:
            raise ValueError(f"malformed Download row {row!r}")
        add(rows, row[0], row[1], public_pairing)
    return rows


def differences(expected, actual):
    for version in sorted(expected.keys() | actual.keys()):
        if version not in expected:
            yield f"{version}: extra Download row"
        elif version not in actual:
            yield f"{version}: missing Download row, expected {expected[version]}"
        else:
            required = expected[version].copy()
            # ORBI-101: blogImage first appeared in 1.2.0. Themes querying it
            # cannot build with earlier plugins, even if the README only lists a floor.
            if tuple(map(int, version.split("."))) < (1, 2, 0):
                required["maximum"] = "0.1.23"
            if version == "1.2.1":
                required["blog images"] = "0.1.24"
            if required != actual[version]:
                yield f"{version}: expected {required}, observed {actual[version]}"


def main(live):
    try:
        expected = readme((ROOT / "README.md").read_text(encoding="utf-8"),
                          (ROOT / "soames-wordpress-plugin.php").read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        print(f"README check failed: {error}", file=sys.stderr)
        return 2
    print(f"README covers the plugin header ({len(expected)} releases).")
    if not live:
        return 0
    try:
        with urlopen(URL, timeout=15) as response:
            body = response.read()
    except (URLError, OSError, HTTPException) as error:
        print(f"Download fetch failed: {error}", file=sys.stderr)
        return 3
    try:
        actual = public(body.decode("utf-8"))
    except ValueError as error:
        print(f"Download parse failed: {error}", file=sys.stderr)
        return 4
    errors = list(differences(expected, actual))
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"All {len(actual)} published pairings match {URL}")
    return 0


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--live", action="store_true", help="also check the public Download page")
    sys.exit(main(cli.parse_args().live))
