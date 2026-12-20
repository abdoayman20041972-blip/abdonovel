#!/usr/bin/env python3
"""Convert spoken dialogue from «...» to "..." using the source text as truth.

Usage: python3 scripts/fix-dialogue.py 379 383 [--src-dir /tmp]

For every Arabic paragraph whose source paragraph contains an ASCII double
quote, the outermost «...» spans are rewritten as "..." (inner «...» for skill
or item names is preserved). Paragraphs the source does not mark as speech keep
their «...». Unbalanced delimiters left by a speech split across paragraphs are
closed so each paragraph carries its own pair.
"""
import json, os, sys

def src_paras(n, src_dir):
    path = os.path.join(src_dir, f"src-{n}.json")
    d = json.load(open(path))
    t = d[0]["text"] if isinstance(d, list) else d["text"]
    blocks, cur = [], []
    for line in t.replace("\r", "").split("\n"):
        line = line.strip()
        if line == "":
            if cur:
                blocks.append(" ".join(cur)); cur = []
        else:
            cur.append(line)
    if cur:
        blocks.append(" ".join(cur))
    return [b for b in blocks if not b.startswith("World’s End:") and "Novel Phoenix" not in b]

def outer_spans(s):
    depth = 0; start = None; out = []
    for i, ch in enumerate(s):
        if ch == "«":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "»":
            if depth > 0:
                depth -= 1
                if depth == 0 and start is not None:
                    out.append((start, i)); start = None
    return out

def convert(s):
    spans = outer_spans(s)
    if not spans:
        return s, 0
    res, last, cnt = [], 0, 0
    for a, b in spans:
        res.append(s[last:a]); res.append('"' + s[a+1:b] + '"')
        last = b + 1; cnt += 1
    res.append(s[last:])
    return "".join(res), cnt

def balance(s):
    # a speech split across two paragraphs: close/open the quote per paragraph
    if s.count('"') % 2 == 1:
        if s.startswith('"') and not s.endswith('"'):
            s = s + '"'
        elif s.endswith('"') and not s.startswith('"'):
            s = '"' + s
        else:
            s = s + '"'
    diff = s.count("«") - s.count("»")
    if diff == 1:
        j = s.index("«")
        return '"' + s[j + 1:] + '"'
    if diff == -1:
        depth = 0
        for k, c in enumerate(s):
            if c == "«":
                depth += 1
            elif c == "»":
                if depth == 0:
                    return '"' + s[:k] + '"' + s[k + 1:]
                depth -= 1
    return s

def main():
    start, end = int(sys.argv[1]), int(sys.argv[2])
    src_dir = "/tmp"
    if "--src-dir" in sys.argv:
        src_dir = sys.argv[sys.argv.index("--src-dir") + 1]
    for n in range(start, end + 1):
        sp = src_paras(n, src_dir)
        p = f"data/novels/worlds-end-keyword/ch-{n}.json"
        d = json.load(open(p))
        P = d["paragraphs"]
        body = P[1:]
        if len(body) != len(sp):
            print(f"SKIP {n}: {len(body)} arabic body paragraphs vs {len(sp)} source")
            continue
        conv = spans = 0
        for i, s in enumerate(sp):
            if '"' in s and '"' not in body[i]:
                newp, c = convert(body[i])
                if c:
                    body[i] = newp; conv += 1; spans += c
        body = [balance(x) for x in body]
        d["paragraphs"] = [P[0]] + body
        json.dump(d, open(p, "w"), ensure_ascii=False, indent=2); open(p, "a").write("\n")
        dq = sum(1 for x in d["paragraphs"] if '"' in x)
        print(f"{n}: {conv} paragraphs converted ({spans} spans), {dq} quoted paragraphs now")

if __name__ == "__main__":
    main()
