#!/usr/bin/python3 -I
"""Writes the finished page into site/, in English and in Arabic.

    /usr/bin/python3 -I build.py

Everything that can be read on the page stands in site.json. A new tool is one entry there and one picture for each
language in pictures/ (NAME-en.webp, NAME-ar.webp, with "dark": true also NAME-en-dark.webp and NAME-ar-dark.webp).
A way to reach the owner appears when its "on" is true and it is filled in: "href" and "shown", for the e-mail "user" and
"host" (the parts before and after the @). A file, such as the CV, lies in files/.
"google" holds the proofs for Google's page for owners, one for each account or address (only what stands in content="…"). Keep them: without its line an account loses its access.
"""
import hashlib
import json
import re
import shutil
import struct
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "site"
DATA = json.loads((ROOT / "site.json").read_text("utf-8"))
RULE = ("default-src 'none'; img-src 'self'; font-src 'self'; style-src 'self'; script-src 'self'; "
        "base-uri 'none'; form-action 'none'")


def words(text):
    """A text of the data as HTML. Only <bdi> may stand in it."""
    return re.sub(r"&lt;(/?bdi(?: dir=\"ltr\")?)&gt;", r"<\1>", escape(text, quote=False))


def marked(sentence):
    """'It [takes a minute].' becomes a sentence with the part that is in the way marked."""
    before, rest = sentence.split("[")
    inside, after = rest.split("]")
    return '%s<mark>%s</mark>%s' % (words(before), words(inside), words(after))


def listed(answer):
    """An answer is one text, or a list of names in Latin letters."""
    if isinstance(answer, str):
        return words(answer)
    return "<ul>%s</ul>" % " ".join('<li><bdi dir="ltr" lang="en">%s</bdi></li>' % words(x) for x in answer)


def size_of(path):
    """Width and height of a WebP picture, so that the page does not jump while pictures arrive."""
    head = path.read_bytes()[:30]
    kind = head[12:16]
    if kind == b"VP8X":
        return int.from_bytes(head[24:27], "little") + 1, int.from_bytes(head[27:30], "little") + 1
    if kind == b"VP8L":
        bits = int.from_bytes(head[21:25], "little")
        return (bits & 0x3FFF) + 1, (bits >> 14 & 0x3FFF) + 1
    wide, high = struct.unpack("<HH", head[26:30])
    return wide & 0x3FFF, high & 0x3FFF


def stamp(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()[:8]


class Page:
    def __init__(self, lang):
        self.lang = lang
        self.text = DATA["page"][lang]
        self.up = "" if lang == "en" else "../"

    def picture(self, tool, first):
        name, alt = "%s-%s" % (tool["picture"], self.lang), escape(tool[self.lang]["alt"])
        light = ROOT / "pictures" / (name + ".webp")
        wide, high = size_of(light)
        dark = ""
        if tool.get("dark"):
            night = light.with_name(name + "-dark.webp")
            dark = '<source media="(prefers-color-scheme: dark)" srcset="%spictures/%s?v=%s">' % (self.up, night.name, stamp(night))
        when = 'fetchpriority="low"' if first else 'loading="lazy"'
        caption = tool[self.lang].get("caption")
        return ('<picture>%s<img src="%spictures/%s?v=%s" width="%d" height="%d" alt="%s" %s decoding="async"></picture>%s'
                % (dark, self.up, light.name, stamp(light), wide, high, alt, when, "<figcaption>%s</figcaption>" % words(caption) if caption else ""))

    def figure_csv(self):
        t = self.text["csv"]
        cell = '<td data-of="%s"><bdi dir="ltr">%s</bdi></td>'
        values = [("0104", "104", "0104"), ("2000000001041", "2E+12", "2000000001041"), ("13.50", "14", "14.00")]
        rows = []
        for title, (inside, excel, ours) in zip(t["rows"], values):
            rows.append('<tr><th scope="row">%s</th>%s%s%s</tr>' % (
                words(title), cell % (escape(t["in"]), inside),
                cell.replace("<td", '<td class="hurt"') % (escape(t["excel"]), excel), cell % (escape(t["ours"]), ours)))
        return ('<div class="drawn csv"><table><thead><tr><td></td><th scope="col">%s</th><th scope="col">%s</th><th scope="col">%s</th></tr></thead>'
                '<tbody>%s</tbody></table></div><figcaption>%s</figcaption>'
                % (words(t["in"]), words(t["excel"]), words(t["ours"]), "".join(rows), words(t["note"])))

    def figure_vat(self):
        t = self.text
        say = escape(json.dumps(t["vat_words"], ensure_ascii=False))
        return ('<div class="drawn vat" id="vat" data-words="%s" data-right="%s" data-wrong="%s"><p class="small">%s</p><p class="number" dir="ltr">300000699600003</p>'
                '<p class="small" id="vat-typed">%s</p><p class="number typed" dir="ltr">3<mark>1</mark>0000699600003</p>'
                '<p class="verdict bad" id="vat-verdict" role="status">%s</p></div><figcaption><span class="needs-script">%s </span>%s</figcaption>'
                % (say, escape(t["vat_right"]), escape(t["vat_wrong"]), words(t["vat_said"]), words(t["vat_typed"]), words(t["vat_words"]["check_digit"]), words(t["vat_hint"]), words(t["vat_blind"])))

    def figure_sum(self):
        """The rule for the tenth digit, worked out for the two numbers of the example."""
        t, weights = self.text["sum"], [3, 5, 7, 13, 17, 19, 23, 29, 31, 1]
        row = '<tr%s aria-label="%s">%s</tr>'
        cells = lambda digits, wrong=-1: "".join('<td>%s</td>' % ("<mark>%s</mark>" % d if i == wrong else d) for i, d in enumerate(digits))
        end = '<tr class="end"><td colspan="10"><b>%s</b> %s</td></tr>'
        for number, text in (("3000006996", t["right_end"]), ("3100006996", t["wrong_end"])):
            assert str(sum(w * int(d) for w, d in zip(weights, number))) in text, "the sum in the text is wrong"
        return ('<figure class="sum"><table><caption><b>%s</b> %s</caption><tbody>%s%s%s%s%s</tbody></table></figure>' % (
            words(t["title"]), words(t["say"]), row % (' class="weights"', words(t["weights"]), cells(weights)),
            row % ("", words(t["right"]), cells("3000006996")), end % (words(t["right"]), words(t["right_end"])),
            row % ("", words(t["wrong"]), cells("3100006996", 1)), end % (words(t["wrong"]), words(t["wrong_end"]))))

    def case(self):
        """The list of numbers. The word "sum" in it is the place of the small table."""
        return "".join('<li class="table">%s</li>' % self.figure_sum() if x == "sum" else '<li><b>%s</b> <span>%s</span></li>' % (x[0], words(x[1]))
                       for x in self.text["case"])

    def figure_creep(self):
        t = self.text["creep"]
        return ('<div class="drawn creep" role="img" aria-label="%s"><p class="small"><bdi dir="ltr">%s</bdi></p><i class="one"></i>'
                '<p class="small">%s</p><div class="many">%s</div></div><figcaption>%s</figcaption>'
                % (escape(t["alt"]), words(t["one"]), words(t["many"]), "<i></i>" * 26, words(t["note"])))

    def both_names(self, tool):
        """The Latin and the Arabic name, the one of the page's language first."""
        name = tool["name"]
        if "ar" not in name:
            return '<bdi lang="en">%s</bdi>' % words(name["en"])
        order = ("en", "ar") if self.lang == "en" else ("ar", "en")
        return " ".join('<bdi lang="%s">%s</bdi>' % (l, words(name[l])) for l in order)

    def answer(self, tool, number):
        t, own = self.text, tool[self.lang]
        figure = self.picture(tool, number == 0) if "picture" in tool else getattr(self, "figure_" + tool["figure"])()
        name = tool["name"].get(self.lang, tool["name"]["en"])
        press = own.get("try") or t["try"].replace("{name}", name)
        shown = tool["try"][self.lang].split("//")[1].split("?")[0].split("#")[0].replace("/releases/latest", "").rstrip("/")
        found = "".join("<div><dt>%s</dt><dd>%s</dd></div>" % (words(t[k]), words(own[k])) for k in ("behind", "tested", "left_out", "open") if k in own)
        note = '<p class="note">%s</p>' % words(own["note"]) if "note" in own else ""
        paper = '<p class="answer paper">%s</p>' % words(own["print"]) if "print" in own else ""
        return """
<article id="{id}"{kind}>
<h3>{sentence}<i class="stop"></i></h3>
<p class="names">{names}</p>
<p class="answer{screen}">{answer}</p>{paper}
<figure>{figure}</figure>
<p class="go"><a class="try" href="{href}">{press}</a> <a href="{code}" aria-label="{code_text}: {plain_name}">{code_text}</a></p>{note}
<dl class="found">{found}</dl>
<p class="address"><bdi dir="ltr">{shown}</bdi></p>
<p class="back"><a href="#sentences">{back}</a></p>
</article>""".format(id=tool["id"], kind=' class="special"' if tool.get("for") else "", sentence=marked(own["sentence"]), names=self.both_names(tool), answer=words(own["answer"]), figure=figure,
                     href=escape(tool["try"][self.lang]), press=words(press), code=escape(tool["code"]), code_text=words(t["code"]),
                     plain_name=escape(name), found=found, shown=shown, back=words(t["back"]), note=note, paper=paper, screen=" screen" if paper else "")

    def sentences(self, tools):
        return "<ul>%s</ul>" % "".join('<li><a href="#%s">%s</a></li>' % (x["id"], marked(x[self.lang]["sentence"])) for x in tools)

    def ways(self):
        """The ways to reach the owner that are switched on. One that is on but empty stops the build."""
        on = [w for w in DATA["reach"] if w["on"]]
        for w in on:
            if not (w["user"] and w["host"] if w["kind"] == "email" else w["href"]):
                raise SystemExit('site.json: "%s" is switched on, but nothing is filled in' % w["kind"])
        return on

    def link_to(self, way):
        """The address of a way. The e-mail address stands in two parts and is put together by page.js."""
        if way["kind"] == "email":
            return 'href="#reach" data-user="%s" data-host="%s"' % (escape(way["user"]), escape(way["host"]))
        href = way["href"] if isinstance(way["href"], str) else way["href"][self.lang]
        return 'href="%s"' % escape(href if ":" in href else self.up + href)

    def reach(self):
        rows = []
        for w in self.ways():
            if w["kind"] == "email":
                at, dot = (" at ", " dot ") if self.lang == "en" else (" ثم @ ثم ", " ثم نقطة ثم ")
                shown = "<bdi>%s</bdi>" % words(w["user"]) + at + dot.join("<bdi>%s</bdi>" % words(x) for x in w["host"].split("."))
                rows.append('<li><a class="try needs-script" %s>%s</a> <span class="mail">%s</span></li>' % (self.link_to(w), words(w[self.lang]), shown))
            else:
                rows.append('<li><a class="try" %s>%s</a> <bdi dir="ltr">%s</bdi></li>' % (self.link_to(w), words(w[self.lang]), words(w["shown"])))
        return "".join(rows)

    def direct(self):
        """One tap from the first view: straight to the owner when there is a way to write, else to the end of the page."""
        write = [w for w in self.ways() if "short" in w]
        return " ".join('<a %s>%s</a>' % (self.link_to(w), words(w["short"][self.lang])) for w in write) or '<a href="#reach">%s</a>' % words(self.text["to_reach"])

    def name(self):
        """The name in Latin letters, on the Arabic page also as the owner writes it in Arabic, when "own_name" is filled."""
        own = self.text.get("own_name")
        return ("<bdi>%s</bdi> " % words(own) if own else "") + '<bdi lang="en">%s</bdi>' % words(self.text["name"])

    def html(self):
        t, lang, up = self.text, self.lang, self.up
        everyone = [x for x in DATA["tools"] if x.get("for") != "developers"]
        developers = [x for x in DATA["tools"] if x.get("for") == "developers"]
        here = DATA["address"] + ("" if lang == "en" else "ar/")
        ofl = '<a href="%sfonts/OFL-Alyamama.txt">%s</a>' % (up, words(t["ofl"]))
        fonts = ["alyamama-latin", "readex-latin"] if lang == "en" else ["alyamama-arabic", "readex-arabic"]
        fill = {
            "lang": lang, "dir": "rtl" if lang == "ar" else "ltr", "up": up, "rule": RULE, "here": here, "home": DATA["address"],
            "other_lang": "ar" if lang == "en" else "en",
            "css": stamp(ROOT / "src/style.css"), "js": stamp(ROOT / "src/page.js"), "share": stamp(ROOT / ("share/share-%s.png" % lang)),
            "preload": "".join('<link rel="preload" href="%sfonts/%s.woff2" as="font" type="font/woff2" crossorigin>\n' % (up, f) for f in fonts),
            "google": "".join('<meta name="google-site-verification" content="%s">\n' % escape(x) for x in DATA["google"]) if lang == "en" else "",
            "question_marked": marked(t["question"]), "reach_marked": marked(t["reach_title"]),
            "list_everyone": self.sentences(everyone), "list_developers": self.sentences(developers),
            "answers_everyone": "".join(self.answer(x, i) for i, x in enumerate(everyone)),
            "answers_developers": "".join(self.answer(x, 9) for x in developers),
            "case_rows": self.case(), "facts": "".join("<li>%s</li>" % words(x) for x in t["facts"]),
            "whole_name": self.name(), "direct": self.direct(), "bare_home": DATA["address"].split("//")[1].strip("/"),
            "reach_words": words(t["reach_text"] if any("short" in w for w in self.ways()) else t["reach_cv"]),
            "about_rows": "".join("<div><dt>%s</dt><dd>%s</dd></div>" % (words(q), listed(a)) for q, a in t["about"]),
            "reach_rows": self.reach(), "fonts_line": words(t["fonts"]).replace("{ofl}", ofl),
        }
        fill.update({k: words(v) for k, v in t.items() if isinstance(v, str) and k not in fill})
        page = (ROOT / "src/page.html").read_text("utf-8")
        page = re.sub(r"\{\{(\w+)\}\}", lambda m: str(fill[m.group(1)]), page)
        return page


def for_search():
    """robots.txt and sitemap.xml: this page and the first page of every tool at this address. Tools with many pages bring a list of their own ("sitemaps")."""
    home = DATA["address"]
    first = {x["try"][lang].split("?")[0] for x in DATA["tools"] for lang in ("en", "ar")}
    rows = [(home, DATA["updated"]), (home + "ar/", DATA["updated"])] + [(u, None) for u in sorted(first) if u.startswith(home)]
    urls = "".join("<url><loc>%s</loc>%s</url>\n" % (escape(u), "<lastmod>%s</lastmod>" % day if day else "") for u, day in rows)
    (OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % urls, "utf-8")
    maps = [home + "sitemap.xml"] + ["%s%s/sitemap.xml" % (home, x) for x in DATA["sitemaps"]]
    (OUT / "robots.txt").write_text("User-agent: *\nAllow: /\n\n%s\n" % "\n".join("Sitemap: " + m for m in maps), "utf-8")


def main():
    if OUT.exists():
        shutil.rmtree(str(OUT))
    (OUT / "ar").mkdir(parents=True)
    used = {x["picture"] for x in DATA["tools"] if "picture" in x}
    (OUT / "pictures").mkdir()
    for path in sorted((ROOT / "pictures").glob("*.webp")):
        if path.name.split("-")[0] in used:
            shutil.copyfile(str(path), str(OUT / "pictures" / path.name))
    shutil.copytree(str(ROOT / "fonts"), str(OUT / "fonts"))
    for name in ("style.css", "page.js", "icon.svg"):
        shutil.copyfile(str(ROOT / "src" / name), str(OUT / name))
    for lang in ("en", "ar"):
        shutil.copyfile(str(ROOT / "share" / ("share-%s.png" % lang)), str(OUT / ("share-%s.png" % lang)))
        target = OUT / ("index.html" if lang == "en" else "ar/index.html")
        target.write_text(Page(lang).html(), "utf-8")
    if (ROOT / "files").exists():
        shutil.copytree(str(ROOT / "files"), str(OUT / "files"))
    for_search()
    (OUT / ".nojekyll").write_text("")
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print("site/ is ready: %d files, %d bytes" % (sum(1 for p in OUT.rglob("*") if p.is_file()), total))


if __name__ == "__main__":
    main()
