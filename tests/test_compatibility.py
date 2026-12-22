import contextlib
import io
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "bin"))
import check_compatibility as check

HEADER = " * Version: 2.0.0\n"
README = """### Compatibility with `soames-astro-theme`

| Plugin | Astro theme (npm) | Notes |
|---|---|---|
| `2.0.0` | `>= 0.1.39` with Optima Express; `>= 0.1.18` otherwise | Security |
| `1.7.0` | `>= 0.1.18` (Preview: `>= 0.1.33`) | Preview |
| `1.2.1` | `>= 0.1.18` | Admin |
| `1.0.0` | `>= 0.1.18` | First |
"""
HTML = """<table><tr><th>Other</th></tr></table>
<table><thead><tr><th>Soames plugin</th><th>soames-astro-theme (npm)</th></tr></thead>
<tbody>
<tr><td>1.0.0</td><td>0.1.18&ndash;0.1.23</td></tr>
<tr><td>1.2.1</td><td>0.1.18+. Blog images require 0.1.24+.</td></tr>
<tr><td>1.7.0</td><td>0.1.18+. Preview requires 0.1.33+.</td></tr>
<tr><td>2.0.0</td><td>0.1.39+ with Optima Express, <strong>update the theme first</strong>. Otherwise 0.1.18+.</td></tr>
</tbody></table>"""


class Compatibility(unittest.TestCase):
    def compare(self, html):
        return list(check.differences(check.readme(README, HEADER), check.public(html)))

    def test_valid_editorial_differences(self):
        self.assertEqual(self.compare(HTML), [])

    def test_feature_labels(self):
        for label, public_label in [("IDX", "IDX"), ("IDX heroes", "IDX hero sections"),
                                    ("listing sitemaps", "Listing sitemaps")]:
            with self.subTest(label=label):
                self.assertEqual(check.readme_pairing(f">= 0.1.18 ({label}: >= 0.1.32)"),
                                 check.public_pairing(f"0.1.18+. {public_label} require 0.1.32+."))

    def test_patch_must_have_own_row(self):
        with self.assertRaisesRegex(ValueError, "2.0.1"):
            check.readme(README, HEADER.replace("2.0.0", "2.0.1"))

    def test_bad_readme(self):
        for bad in [README.replace("1.7.0", "2.0.0"), README.replace("0.1.33", ""),
                    README.replace("Preview:", "Unknown:"), README.replace("| Admin |", "| |"),
                    README.replace("1.2.1", "1.x"), README.split("| `2.0.0")[0]]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                check.readme(bad, HEADER)

    def test_versions_and_features(self):
        for old, new in [("0.1.33", "0.1.32"), ("Preview", "IDX"),
                         ("0.1.23", "0.1.24"), ("0.1.18", "0.1.19"),
                         (" Blog images require 0.1.24+.", ""), (" Preview requires 0.1.33+.", "")]:
            with self.subTest(old=old):
                self.assertTrue(self.compare(HTML.replace(old, new)))
        swapped = HTML.replace("0.1.39", "0.1.18").replace("Otherwise 0.1.18", "Otherwise 0.1.39")
        self.assertIn("2.0.0", self.compare(swapped)[0])

    def test_missing_and_extra(self):
        diff = self.compare(HTML.replace("1.7.0", "1.7.1"))
        self.assertIn("1.7.0: missing", diff[0])
        self.assertIn("1.7.1: extra", diff[1])

    def test_invalid_page(self):
        for bad in ["", HTML + HTML, HTML.replace("1.7.0", "2.0.0"),
                    HTML.replace("0.1.33+", "unknown"), HTML.replace("</table>", "")]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                check.public(bad)

    @patch.object(check, "urlopen")
    def test_network_modes(self, fetch):
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(check.main(False), 0)
            fetch.assert_not_called()
            fetch.return_value.__enter__.return_value.read.return_value = b"Bad gateway"
            self.assertEqual(check.main(True), 4)
            fetch.side_effect = TimeoutError()
            self.assertEqual(check.main(True), 3)


if __name__ == "__main__":
    unittest.main()
