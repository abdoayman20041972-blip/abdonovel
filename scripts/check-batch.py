#!/usr/bin/env python3
"""Pre-push gate for worlds-end-keyword batches.

Usage: python3 scripts/check-batch.py 373 377 [--src-dir /tmp]

Fails (exit 1) when a chapter breaks a hard rule:
  1. zero Latin letters anywhere (the absolute rule)
  2. dialogue must use " (ASCII double quote), never «» only
     - if the source text is available (src-<n>.json), the number of
       paragraphs carrying " is compared with the source
     - otherwise a ratio heuristic is used: a chapter with >= 20 paragraphs
       and 0 double quotes is rejected
  3. approved terminology: banned variants are rejected
  4. ellipsis must be the single character «…» (U+2026), never three ASCII dots
     (from 563; a paragraph that is nothing but dots is a scene break and is exempt)
"""
import json, os, re, sys

BANNED = {
    "ساحة المعركة النجمية الغريبة": "ساحة معركة النجوم الغريبة",
    "ساحة النجم الغريب": "ساحة معركة النجوم الغريبة",
    "تنمية/ممارس": "تمرين/متدرب",
    "ساحة المحاكاة": "حقل المحاكاة",
}

EXCL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "source-exclusions.json")

def load_exclusions():
    if not os.path.exists(EXCL_PATH):
        return {}
    return json.load(open(EXCL_PATH))

def source_blocks(n, src_dir, exclusions=None):
    path = os.path.join(src_dir, f"src-{n}.json")
    if not os.path.exists(path):
        return None
    raw = json.load(open(path))
    text = raw[0]["text"] if isinstance(raw, list) else raw["text"]
    blocks, cur = [], []
    for line in text.replace("\r", "").split("\n"):
        line = line.strip()
        if line == "":
            if cur:
                blocks.append(" ".join(cur)); cur = []
        else:
            cur.append(line)
    if cur:
        blocks.append(" ".join(cur))
    blocks = [b for b in blocks if not b.startswith("World\u2019s End:") and "Novel Phoenix" not in b]
    # page-level boilerplate: machine-translation preambles, ads, licence lines
    if exclusions:
        drop_lines = exclusions.get("boilerplate", {}).get("drop_lines", [])
        for pat in drop_lines:
            blocks = [b for b in blocks if not b.startswith(pat)]
    drop = 0
    if exclusions and str(n) in exclusions:
        drop = int(exclusions[str(n)].get("drop_tail_blocks", 0))
    if drop:
        blocks = blocks[:len(blocks) - drop]
    return blocks

SPEECH = re.compile(
    r"\b(said|asked|replied|answered|added|muttered|explained|greeted|called|shouted|roared|"
    r"yelled|whispered|cried|sighed|laughed|chuckled|snorted|hissed|barked|murmured|exclaimed|"
    r"continued|went on)\s*,?\s*$", re.I)

def is_dialogue(block):
    """True when a source block's double quotes carry speech rather than a name or title."""
    stripped = block.strip()
    if stripped.startswith('"'):
        # a short quoted name at the head of a sentence ("Plucking feathers…" required…) is not speech
        if re.match(r'^"([^"]{1,60})"\s+[a-z]', stripped):
            pass
        # a whole paragraph that is one quoted title with no speech punctuation is a title, not dialogue
        elif re.match(r'^"[^"]{25,}"$', stripped) and not re.search(r"[.!?…,]", stripped[1:-1]):
            pass
        else:
            return True
    for m in re.finditer(r'"([^"]*)"', block):
        before = block[max(0, m.start() - 30):m.start()].rstrip()
        if before.endswith(':') or SPEECH.search(before):
            return True
    return False

def source_body_blocks(n, src_dir, exclusions=None):
    """Source blocks numbered like the translation body paragraphs (header line excluded)."""
    blocks = source_blocks(n, src_dir, exclusions)
    if blocks is None:
        return None
    return [b for b in blocks if not re.match(r"^Chapter\s+\d+", b)]

def check_non_dialogue(n, src_dir, exclusions):
    """Every block declared as a name/title quote must really be one, checked paragraph by paragraph."""
    entry = (exclusions or {}).get(str(n), {})
    declared = entry.get("blocks")
    nq = int(entry.get("non_dialogue_quotes", 0) or 0)
    if not declared and not nq:
        return []
    problems = []
    if not declared:
        problems.append(f"non_dialogue_quotes={nq} without a blocks list")
        return problems
    if len(declared) != nq:
        problems.append(f"non_dialogue_quotes={nq} but {len(declared)} blocks listed")
    body = source_body_blocks(n, src_dir, exclusions)
    if body is None:
        problems.append("non_dialogue_quotes declared but no source file to verify against")
        return problems
    for idx in declared:
        if not isinstance(idx, int) or idx < 1 or idx > len(body):
            problems.append(f"declared block {idx} out of range (1..{len(body)})")
            continue
        block = body[idx - 1]
        if '"' not in block:
            problems.append(f"declared block {idx} has no quote in the source")
        elif is_dialogue(block):
            problems.append(f"declared block {idx} is speech, not a name/title: {block[:70]}")
    return problems

def source_quote_paragraphs(n, src_dir, exclusions=None):
    blocks = source_blocks(n, src_dir, exclusions)
    if blocks is None:
        return None
    n_q = sum(1 for b in blocks if '"' in b)
    # a chapter may quote titles/IDs rather than speech; those are declared per chapter
    if exclusions and str(n) in exclusions:
        n_q -= int(exclusions[str(n)].get("non_dialogue_quotes", 0))
    return max(n_q, 0)

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    start, end = int(args[0]), int(args[1])
    src_dir = "/tmp"
    for i, a in enumerate(sys.argv):
        if a == "--src-dir":
            src_dir = sys.argv[i + 1]
    exclusions = load_exclusions()
    bad = False
    for n in range(start, end + 1):
        path = f"data/novels/worlds-end-keyword/ch-{n}.json"
        if not os.path.exists(path):
            print(f"FAIL {n}: missing {path}"); bad = True; continue
        paras = json.load(open(path))["paragraphs"]
        problems = []
        latin = [i for i, p in enumerate(paras) if re.search(r"[A-Za-z\u0400-\u04FF\u0370-\u03FF\u0590-\u05FF]", p)]
        if latin:
            problems.append(f"Latin/Cyrillic/Greek letters in paragraphs {latin[:5]}")
        dots_only = re.compile(r"^[.\u2026]+$")
        ascii_ell = [i for i, p in enumerate(paras) if "..." in p and not dots_only.match(p.strip())]
        if ascii_ell:
            problems.append(f"ASCII ellipsis ... in paragraphs {ascii_ell[:5]} (use \u00ab\u2026\u00bb U+2026)")
        scene_breaks = [i for i, p in enumerate(paras) if dots_only.match(p.strip())]
        dq = sum(p.count('"') for p in paras)
        dq_paras = sum(1 for p in paras if '"' in p)
        src_dq = source_quote_paragraphs(n, src_dir, exclusions)
        src_blocks = source_blocks(n, src_dir, exclusions)
        if src_blocks is not None and not (len(src_blocks) <= len(paras) <= len(src_blocks) + 1):
            problems.append(f"paragraph count: {len(paras)} vs source {len(src_blocks)} (allowed +1 for title)")
        if src_dq is None:
            # no source available: a real chapter of this novel is dialogue-heavy
            if dq_paras < max(2, len(paras) // 3):
                problems.append(
                    f"only {dq_paras} paragraphs use \" out of {len(paras)}; "
                    "dialogue must use \" (provide --src-dir for a precise check)")
        else:
            if src_dq > 0 and dq_paras < src_dq - 2:
                problems.append(f"dialogue quotes: {dq_paras} paragraphs vs source {src_dq}")
        problems.extend(check_non_dialogue(n, src_dir, exclusions))
        short_company = [i for i, p in enumerate(paras) if re.search(r"(?<!شركة )الترفيه الكوني(?!ة)", p)]
        if short_company:
            problems.append(f"short company form «الترفيه الكوني» in {len(short_company)} paragraphs (use «شركة الترفيه الكونية»)")
        for bad_term, good in BANNED.items():
            hits = [i for i, p in enumerate(paras) if bad_term in p]
            if hits:
                problems.append(f"banned term «{bad_term}» in {len(hits)} paragraphs (use «{good}»)")
        if problems:
            bad = True
            print(f"FAIL {n}: " + " | ".join(problems))
        else:
            note = f", scene-break dot lines {scene_breaks}" if scene_breaks else ""
            print(f"ok   {n}: {len(paras)} paragraphs, {dq_paras} quoted paragraphs{note}")
    print("RESULT:", "REJECTED" if bad else "PASS")
    sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
