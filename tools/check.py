#!/usr/bin/python3 -I
"""Checks the built page without a browser. It needs no network: links are checked by their form.

    /usr/bin/python3 -I tools/check.py      ends with 1 when something is wrong
"""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE, DATA = ROOT / "site", json.loads((ROOT / "site.json").read_text("utf-8"))
PAGES = {"en": SITE / "index.html", "ar": SITE / "ar/index.html"}
WORDS = {"one": "1", "two": "2", "four": "4", "five": "5", "six": "6"}
bad = 0


def check(right, what, more=""):
    global bad
    bad += not right
    print("ok   " if right else "WRONG", what, more)


class Reader(HTMLParser):
    """Collects the addresses, the ids and the visible text of a page."""
    def __init__(self, text):
        super().__init__()
        self.links, self.parts, self.ids, self.text, self.hidden, self.inline = [], [], set(), [], 0, []
        self.feed(text)

    def handle_starttag(self, tag, pairs):
        have = dict(pairs)
        self.ids.add(have.get("id"))
        self.hidden += tag in ("script", "style")
        self.inline += [k for k in have if k == "style" or k.startswith("on")]
        if tag == "a":
            self.links.append((have.get("href", ""), have))
        elif "src" in have or (tag == "link" and have.get("rel") not in ("canonical", "alternate")):
            self.parts.append(have.get("src") or have["href"])
        if "srcset" in have:
            self.parts.append(have["srcset"])

    def handle_endtag(self, tag):
        self.hidden -= tag in ("script", "style")

    def handle_data(self, data):
        if not self.hidden:
            self.text.append(data)


def numbers(value):
    """Every number in a text, a list or a whole block of the data."""
    if isinstance(value, dict):
        value = list(value.values())
    if isinstance(value, list):
        return set().union(set(), *map(numbers, value))
    value = re.sub(r'<bdi[^>]*>|</bdi>|\{\w+\}|\b3D\b', "", str(value))
    return {n.rstrip(".,") for n in re.findall(r"\d[\d.,]*", value)}


# Links and parts
own = ("https://github.com/Mabdelbaky1-lab", "https://mabdelbaky1-lab.github.io/")
ways = [w for w in DATA["reach"] if w["on"]]
allowed = {h for w in ways if "href" in w for h in (w["href"].values() if isinstance(w["href"], dict) else [w["href"]])}
read = {lang: Reader(path.read_text("utf-8")) for lang, path in PAGES.items()}
for lang, page in read.items():
    wrong = []
    for href, have in page.links:
        if href.startswith("#"):
            if href[1:] not in page.ids:
                wrong.append(href)
        elif ":" in href:
            if not (href in allowed or href.startswith(own) and re.fullmatch(r"https://[a-z0-9.-]+(/[\w.#?=-]*)*", href)):
                wrong.append(href)
        elif not (PAGES[lang].parent / href.split("?")[0]).resolve().exists():
            wrong.append(href)
    check(not wrong, lang + ": every link has a right form and a place", " ".join(wrong))
    other = [p for p in page.parts if ":" in p or not (PAGES[lang].parent / p.split("?")[0]).resolve().is_file()]
    check(not other, lang + ": every part of the page lies in the folder", " ".join(other))
    raw = PAGES[lang].read_text("utf-8")
    check("default-src 'none'" in raw and "unsafe" not in raw and not page.inline, lang + ": strict security policy, nothing inline")
    check(raw.count("{{") == 0, lang + ": no empty place in the page")
code = "".join((SITE / n).read_text("utf-8") for n in ("page.js", "style.css"))
check(not re.search(r"fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|document\.cookie|@import|url\((?!fonts/)", code),
      "the script and the style ask nobody and store nothing")

# For search engines: every page of a tool at this address once, nothing else, and the lists of the tools with many pages
listed = re.findall(r"<loc>([^<]+)</loc>", (SITE / "sitemap.xml").read_text("utf-8"))
pages = {DATA["address"], DATA["address"] + "ar/"} | {u.split("?")[0] for x in DATA["tools"] for u in x["try"].values() if u.startswith(DATA["address"])}
maps = re.findall(r"^Sitemap: (\S+)$", (SITE / "robots.txt").read_text("utf-8"), re.M)
check(sorted(listed) == sorted(pages) and maps == [DATA["address"] + "sitemap.xml"] + ["%s%s/sitemap.xml" % (DATA["address"], x) for x in DATA["sitemaps"]], "search engines find every tool")

# Both languages say the same
pairs = [(t["id"], t["en"], t["ar"]) for t in DATA["tools"]] + [("page", DATA["page"]["en"], DATA["page"]["ar"])]
missing = [(name, k) for name, a, b in pairs for k in set(a) ^ set(b) if k != "own_name"]
check(not missing, "every text is there in both languages", str(missing or ""))
# 0 and 1 are often words. In "vat_blind" the English text writes 3rd and 8th, the Arabic one uses words.
unlike = [(name, k) for name, a, b in pairs for k in a if k in b and k != "vat_blind" and (numbers(a[k]) ^ numbers(b[k])) - {"0", "1"}]
check(not unlike, "the same numbers in both languages", str(unlike or ""))

# Numbers against the notes, and the notes against the READMEs
notes = {}
for block in re.split(r"^## ", (ROOT / "notes/facts.md").read_text("utf-8"), flags=re.M)[1:]:
    name = re.match(r"([\w-]+):", block)
    if name:
        rows = [re.split(r"(?<!\\)\|", line)[1:4] for line in block.splitlines() if line.startswith("|")][2:]
        notes[name.group(1)] = [[cell.strip().replace("\\|", "|") for cell in row] for row in rows]
known = {name: set().union(*(numbers([r[0], r[2]]) | {WORDS[w] for w in re.findall(r"\w+", r[2]) if w in WORDS} for r in rows)) for name, rows in notes.items()}
SOURCE = {"case_wrong": "nomangle", "csv": "nomangle", "creep": "cargo-creep"}
VAT = ("case", "sum", "vat_blind", "vat_words", "vat_said", "vat_typed", "vat_right", "vat_wrong", "vat_hint")
loose = []
for lang in ("en", "ar"):
    for key, value in DATA["page"][lang].items():
        source = SOURCE.get(key, "saudi-vat-check" if key in VAT else "person")
        loose += [(lang, key, n) for n in numbers(value) - known[source]]
    for tool in DATA["tools"]:
        source = tool["code"].split("/")[4]
        loose += [(lang, source, n) for n in numbers(tool[lang]) - known[source]]
check(not loose, "every number on the page stands in notes/facts.md", str(loose or ""))

seen, there, false = 0, 0, []
for name, rows in notes.items():
    folder = ROOT.parent / {"person": "github-profile", "whose-desk": "portal"}.get(name, name)
    folder = next(iter(sorted(ROOT.parent.glob(name + "*/publish"))), folder)
    for what, where, quoted in rows:
        file, line = where.rsplit(" ", 1) if " " in where else ("README.md", where)
        there += bool(quoted)
        if quoted and (folder / file).exists():
            seen += 1
            lines = (folder / file).read_text("utf-8").splitlines()
            if int(line) > len(lines) or quoted not in lines[int(line) - 1]:
                false.append("%s %s %s" % (name, file, line))
check(not false, "the notes against the files of the projects", "; ".join(false) or ("%d of %d lines compared" % (seen, there) if seen else "not done: the projects do not lie beside this folder"))

# Words
for lang, page in read.items():
    text = " ".join(page.text)
    check(not re.search(r"passionate|innovative|cutting-edge|leverage|seamless|solutions-driven|crafted", text, re.I), lang + ": none of the empty words")
    names = [n for t in DATA["tools"] for n in t["name"].values()] + [DATA["page"]["en"]["name"]]
    check(all(n in text for n in names), lang + ": both names of every tool, and the whole name of the owner", " ".join(n for n in names if n not in text))
    check(len(re.findall(r"\bAI\b|الذكاء الاصطناعي", text)) == 1, lang + ": exactly one line about AI")

# Nothing private: no e-mail address in plain letters, no telephone number, no folder of a computer, nothing that is switched off
private = []
for path in [p for d in ("site", "src", "tools", "notes", "pictures", "share") for p in (ROOT / d).rglob("*")] + sorted(ROOT.glob("*")):
    if path.suffix in (".html", ".js", ".mjs", ".css", ".json", ".md", ".py", ".sh", ".svg", ".txt", ".yml", ""):
        if path.is_file() and not path.name.startswith("OFL"):
            text = path.read_text("utf-8")
            for m in re.findall(r"[\w.+-]+@[\w-]+\.[a-z]{2,}|(?:\+|00)966[\d ]{8,}|\b05\d{8}\b|/(?:Users|home)/\w+|file://\w+", text):
                private.append("%s: %s" % (path.relative_to(ROOT), m))
    elif path.suffix in (".webp", ".png") and re.search(rb"EXIF|eXIf|XMP |tEXt|iTXt", path.read_bytes()):
        private.append("%s: a text inside the picture" % path.relative_to(ROOT))
check(not private, "nothing private in the files", "; ".join(private[:5]))
filled = [w["kind"] for w in DATA["reach"] if not w["on"] and (w.get("user") or w.get("shown") or (isinstance(w.get("href"), str) and w["href"]))]
check(not filled, "no way to reach the owner is filled in but switched off", " ".join(filled))

# Sizes
sizes = {p.relative_to(SITE).as_posix(): p.stat().st_size for p in SITE.rglob("*") if p.is_file()}
check(sum(sizes.values()) < 1500000, "the whole folder below 1.5 MB", "%d bytes" % sum(sizes.values()))
large = [(n, s) for n, s in sizes.items() if n.endswith(".webp") and s > 70000]
check(not large, "no picture above 70 KB", str(large or ""))
for lang in PAGES:
    head = (SITE / ("share-%s.png" % lang)).read_bytes()[16:24]
    check((int.from_bytes(head[:4], "big"), int.from_bytes(head[4:], "big")) == (1200, 630), lang + ": the picture for shared links is 1200 x 630")

print("%d wrong" % bad if bad else "All right")
sys.exit(1 if bad else 0)
