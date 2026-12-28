#!/usr/bin/python3 -I
"""Writes the finished page into site/, in English and in Arabic.

    /usr/bin/python3 -I build.py

Everything that can be read on the page stands in site.json. A new tool is one entry there and one picture for each
language in pictures/ (NAME-en.webp, NAME-ar.webp, with "dark": true also NAME-en-dark.webp and NAME-ar-dark.webp).
A way to reach the owner appears when its "on" is true and its "href" is filled.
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
    return "<ul>%s</ul>" % "".join('<li><bdi dir="ltr" lang="en">%s</bdi></li>' % words(x) for x in answer)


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
        return ('<picture>%s<img src="%spictures/%s?v=%s" width="%d" height="%d" alt="%s" %s decoding="async"></picture>'
                % (dark, self.up, light.name, stamp(light), wide, high, alt, when))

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
                '<p class="verdict bad" id="vat-verdict" role="status">%s</p></div><figcaption class="needs-script">%s</figcaption>'
                % (say, escape(t["vat_right"]), escape(t["vat_wrong"]), words(t["vat_said"]), words(t["vat_typed"]), words(t["vat_words"]["check_digit"]), words(t["vat_hint"])))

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
        shown = tool["try"][self.lang].split("//")[1].split("?")[0].split("#")[0].replace("/releases/latest", "")
        found = "".join("<div><dt>%s</dt><dd>%s</dd></div>" % (words(t[k]), words(own[k])) for k in ("behind", "tested", "left_out"))
        return """
<article id="{id}"{kind}>
<h3>{sentence}<i class="stop"></i></h3>
<p class="names">{names}</p>
<p class="answer">{answer}</p>
<figure>{figure}</figure>
<p class="go"><a class="try" href="{href}">{press}</a> <a href="{code}" aria-label="{code_text}: {plain_name}">{code_text}</a></p>
<dl class="found">{found}</dl>
<p class="address"><bdi dir="ltr">{shown}</bdi></p>
<p class="back"><a href="#sentences">{back}</a></p>
</article>""".format(id=tool["id"], kind=' class="special"' if tool.get("for") else "", sentence=marked(own["sentence"]), names=self.both_names(tool), answer=words(own["answer"]), figure=figure,
                     href=escape(tool["try"][self.lang]), press=words(press), code=escape(tool["code"]), code_text=words(t["code"]),
                     plain_name=escape(name), found=found, shown=shown, back=words(t["back"]))

    def sentences(self, tools):
        return "<ul>%s</ul>" % "".join('<li><a href="#%s">%s</a></li>' % (x["id"], marked(x[self.lang]["sentence"])) for x in tools)

    def reach(self):
        ways = [w for w in DATA["reach"] if w["on"] and w["href"]]
        return "".join('<li><a class="try" href="%s">%s</a> <bdi dir="ltr">%s</bdi></li>'
                       % (escape(w["href"]), words(w[self.lang]), words(w["shown"])) for w in ways)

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
            "question_marked": marked(t["question"]), "reach_marked": marked(t["reach_title"]),
            "list_everyone": self.sentences(everyone), "list_developers": self.sentences(developers),
            "answers_everyone": "".join(self.answer(x, i) for i, x in enumerate(everyone)),
            "answers_developers": "".join(self.answer(x, 9) for x in developers),
            "case_rows": "".join('<li><b>%s</b> <span>%s</span></li>' % (n, words(x)) for n, x in t["case"]),
            "about_rows": "".join("<div><dt>%s</dt><dd>%s</dd></div>" % (words(q), listed(a)) for q, a in t["about"]),
            "reach_rows": self.reach(), "fonts_line": words(t["fonts"]).replace("{ofl}", ofl),
        }
        fill.update({k: words(v) for k, v in t.items() if isinstance(v, str) and k not in fill})
        page = (ROOT / "src/page.html").read_text("utf-8")
        page = re.sub(r"\{\{(\w+)\}\}", lambda m: str(fill[m.group(1)]), page)
        return page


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
    (OUT / ".nojekyll").write_text("")
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print("site/ is ready: %d files, %d bytes" % (sum(1 for p in OUT.rglob("*") if p.is_file()), total))


if __name__ == "__main__":
    main()
