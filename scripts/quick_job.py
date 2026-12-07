#!/usr/bin/env python3
"""Turn a one-line phone script into a job:  "Title || narration 1 || narration 2 ..."

Each narration becomes a scene. Visuals are chosen automatically: a title card,
then alternating bullet/stat/quote layouts derived from the sentence text, and an outro.
(For richer visuals, ask Claude to write the job instead.)
"""
import json
import re
import sys

parts = [p.strip() for p in sys.argv[1].split("||") if p.strip()]
title, narrs = parts[0], parts[1:] or [parts[0]]
scenes = []
for i, n in enumerate(narrs):
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", n) if s.strip()]
    num = re.search(r"(\d+(?:\.\d+)?)\s*(%|percent|million|billion|km|years?)?", n)
    if i == 0:
        vis = {"type": "title", "title": title, "subtitle": sentences[0][:70]}
    elif i == len(narrs) - 1 and len(narrs) > 2:
        vis = {"type": "outro", "title": sentences[-1][:48], "subtitle": title}
    elif num and i % 3 == 2:
        unit = num.group(2) or ""
        vis = {"type": "stat", "value": float(num.group(1)), "suffix": "%" if unit in ("%", "percent") else (" " + unit if unit else ""), "label": sentences[0][:60]}
    elif len(sentences) >= 2:
        vis = {"type": "bullets", "heading": sentences[0][:48], "items": [s[:52] for s in sentences[1:5]]}
    else:
        vis = {"type": "quote", "text": n[:140]}
    scenes.append({"narration": n, "visual": vis})
print(json.dumps({"title": title, "theme": "midnight", "music": {"mood": "inspiring"}, "voice": {"engine": "auto"}, "scenes": scenes}, indent=2))
