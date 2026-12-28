# mabdelbaky1-lab.github.io

My page, in English and in Arabic: nine sentences about things that get in people's way, and for each one an answer you can open and try.

**[Open the page](https://mabdelbaky1-lab.github.io/)** · [بالعربية](#بالعربية)

It loads nothing from other servers, stores nothing and counts nobody. Without JavaScript only the number to try is missing.

```sh
./open.sh     # builds the page and shows it in your browser
./check.sh    # builds it and checks it, in less than a minute
```

The page needs nothing but Python 3.9. The check also needs Node 22 and Google Chrome.

| To change | Go to |
| --- | --- |
| Any text, in both languages | `site.json` |
| A way to reach me | `site.json`, "reach": fill it in and set "on" to true. An e-mail address stands there in two parts, "user" and "host" |
| A new tool | one entry under "tools" in `site.json`, one picture for each language in `pictures/`, its numbers in `notes/facts.md` |
| The look | `src/style.css`. Orange has one meaning: this is in the way |

In a sentence, the part in `[square brackets]` is what is in the way. Every number on the page stands in [`notes/facts.md`](notes/facts.md) with its source, and `check.sh` compares them. `node tools/pictures.mjs` takes the pictures again when the projects lie beside this folder, `node tools/share.mjs` draws the pictures for shared links, and `node tools/look.mjs` takes pictures of the whole page.

The code is free under the MIT licence. The texts and pictures about me are not. Fonts: Alyamama and Readex Pro, SIL Open Font License. AI tools helped in the process.

<div dir="rtl">

## بالعربية

صفحتي بالعربية والإنجليزية: تسع جمل عن أشياء تعطّل الناس، ومع كل جملة جواب تفتحه وتجرّبه.

**[افتح الصفحة](https://mabdelbaky1-lab.github.io/ar/)**

لا تحمّل الصفحة شيئًا من خوادم أخرى، ولا تحفظ شيئًا، ولا تحصي زوّارها.

- الأمر <code dir="ltr">./open.sh</code> يبني الصفحة ويعرضها في متصفحك.
- الأمر <code dir="ltr">./check.sh</code> يبنيها ويفحصها في أقل من دقيقة.
- كل النصوص باللغتين في الملف <code dir="ltr">site.json</code>، ومصدر كل رقم في الملف <code dir="ltr">notes/facts.md</code>.

الكود مجاني برخصة MIT. أما النصوص والصور التي تخصّني فليست كذلك. وساعدت أدوات الذكاء الاصطناعي في العمل.

</div>
