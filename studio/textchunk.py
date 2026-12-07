"""Split long narration into TTS-friendly chunks.

Chunks end on sentence boundaries where possible, so prosody stays natural, and
never exceed ``max_chars`` (long sentences are split on commas/semicolons, then
on word boundaries as a last resort).
"""
from __future__ import annotations

import re

_ABBREV = {"mr.", "mrs.", "ms.", "dr.", "prof.", "e.g.", "i.e.", "etc.", "vs.", "st.", "no.", "u.s."}


def split_sentences(text: str) -> list[str]:
    text = re.sub(r"\s+", " ", text.strip())
    if not text:
        return []
    parts = re.split(r"(?<=[.!?…])\s+(?=[\"'“(A-Z0-9])", text)
    out: list[str] = []
    for p in parts:
        if out and out[-1].split()[-1].lower() in _ABBREV:
            out[-1] = out[-1] + " " + p
        else:
            out.append(p)
    return [s.strip() for s in out if s.strip()]


def _split_long(sentence: str, max_chars: int) -> list[str]:
    if len(sentence) <= max_chars:
        return [sentence]
    pieces = re.split(r"(?<=[,;:—–])\s+", sentence)
    out, cur = [], ""
    for p in pieces:
        if len(p) > max_chars:  # no punctuation to split on: fall back to words
            words, p = p.split(), ""
            for w in words:
                if len(cur) + len(w) + 1 > max_chars and cur:
                    out.append(cur)
                    cur = w
                else:
                    cur = f"{cur} {w}".strip()
            continue
        if len(cur) + len(p) + 1 > max_chars and cur:
            out.append(cur)
            cur = p
        else:
            cur = f"{cur} {p}".strip()
    if cur:
        out.append(cur)
    return out


def chunk_text(text: str, max_chars: int = 280, min_chars: int = 40) -> list[str]:
    """Group sentences into chunks of at most ``max_chars``.

    Very short sentences are merged with their neighbour so the model gets
    enough context for natural intonation.
    """
    sentences: list[str] = []
    for s in split_sentences(text):
        sentences.extend(_split_long(s, max_chars))
    chunks: list[str] = []
    for s in sentences:
        if chunks and (len(chunks[-1]) < min_chars or len(s) < min_chars // 2) and len(chunks[-1]) + len(s) + 1 <= max_chars:
            chunks[-1] = f"{chunks[-1]} {s}"
        else:
            chunks.append(s)
    return chunks
