"""Build the static morphology API (data/) from the Quranic Arabic Corpus.

Source: quran-morphology.txt (Quranic Arabic Corpus v0.4, Kais Dukes, GNU GPL),
mirrored at https://github.com/mustafa0x/quran-morphology

Outputs
  data/roots.json      {root: {"n": count, "l": {lemma: count}, "v": "s:a:w s:a:w ..."}}
  data/lemmas.json     {lemma: {"r": root, "p": pos, "v": "s:a:w ..."}}
  data/morph/{s}.json  {ayah: [[word, root, lemma, pos], ...]}
"""
import json
import os
import sys
from collections import OrderedDict, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "quran-morphology.txt")
OUT = os.path.join(HERE, "..", "data")

# word key (s, a, w) -> list of segments
words = OrderedDict()
with open(SRC, encoding="utf-8") as fh:
    for line in fh:
        line = line.rstrip("\n")
        if not line:
            continue
        loc, form, tag, feats = line.split("\t")
        s, a, w, _seg = (int(x) for x in loc.split(":"))
        f = feats.split("|")
        info = {"form": form, "tag": tag, "feats": f}
        for x in f:
            if x.startswith("ROOT:"):
                info["root"] = x[5:]
            elif x.startswith("LEM:"):
                info["lemma"] = x[4:]
        words.setdefault((s, a, w), []).append(info)

POS_NAMES = {"N": "nom", "V": "verbe", "P": "particule"}

morph = defaultdict(lambda: defaultdict(list))
roots = {}
lemmas = {}

for (s, a, w), segs in words.items():
    text = "".join(seg["form"] for seg in segs)
    stem = next((g for g in segs if "PREF" not in g["feats"] and "SUFF" not in g["feats"]), segs[0])
    root = next((g["root"] for g in segs if "root" in g), "")
    lemma = stem.get("lemma") or next((g["lemma"] for g in segs if "lemma" in g), "")
    first = stem["feats"][0] if stem["feats"] else ""
    pos = first if first and ":" not in first and stem["tag"] != "V" else stem["tag"]
    morph[s][a].append([text, root, lemma, pos])
    key = f"{s}:{a}:{w}"
    if root:
        r = roots.setdefault(root, {"n": 0, "l": {}, "v": []})
        r["n"] += 1
        if lemma:
            r["l"][lemma] = r["l"].get(lemma, 0) + 1
        r["v"].append(key)
    if lemma:
        l = lemmas.setdefault(lemma, {"r": root, "p": pos, "v": []})
        l["v"].append(key)

os.makedirs(os.path.join(OUT, "morph"), exist_ok=True)
for s, ayahs in morph.items():
    with open(os.path.join(OUT, "morph", f"{s}.json"), "w", encoding="utf-8") as fh:
        json.dump(ayahs, fh, ensure_ascii=False, separators=(",", ":"))

for r in roots.values():
    r["v"] = " ".join(r["v"])
for l in lemmas.values():
    l["v"] = " ".join(l["v"])

with open(os.path.join(OUT, "roots.json"), "w", encoding="utf-8") as fh:
    json.dump(roots, fh, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(OUT, "lemmas.json"), "w", encoding="utf-8") as fh:
    json.dump(lemmas, fh, ensure_ascii=False, separators=(",", ":"))

print(f"{len(words)} words, {len(roots)} roots, {len(lemmas)} lemmas, {len(morph)} surahs")
