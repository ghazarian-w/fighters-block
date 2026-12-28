#!/usr/bin/env python3
"""Check ESM wiring in js/*.js: every cross-module name used is imported,
and every imported name is actually exported by its target module.

Static, dependency-free. The run*.mjs suites concatenate sources and
cannot catch missing ESM imports; tests/smoke.mjs catches them at
runtime for executed paths, this catches them statically and
exhaustively. Leaf data modules (data.js/text.js/store.js) import
nothing by design and are skipped as *sources* of usage, but imports
*of* them are still verified.

Usage: python3 tools/check_imports.py  (exit 1 on any problem)
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILES = sorted((ROOT / "js").glob("*.js"))
LEAF = {"data.js", "text.js", "store.js"}
IMPORT_RE = re.compile(r'import\s*\{([^}]*)\}\s*from\s*"([^"]+)";', re.S)
EXPORT_RE = re.compile(r'^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)', re.M)
EXPORT_LIST_RE = re.compile(r'^export\s*\{([^}]*)\}', re.M)
LOCAL_RE = re.compile(r'\b(?:let|const|var|function|class)\s+([A-Za-z_$][\w$]*)')
PARAMS_RE = re.compile(r'(?:function\s*\w*\s*|\()\(([^()]*)\)\s*(?:\{|=>)')
ARROW_ONE_RE = re.compile(r'(?<![\w$.])([A-Za-z_$][\w$]*)\s*=>')


def strip_strings_comments(code):
    """Blank out comments and string/template literal text, keeping
    ${...} expressions (real code) intact."""
    out = []
    i, n = 0, len(code)
    state = "code"
    tpl_depths = []  # brace depth per open ${

    def brace(ch):
        if not tpl_depths:
            return
        if ch == "{":
            tpl_depths[-1] += 1
        elif ch == "}":
            if tpl_depths[-1] == 0:
                tpl_depths.pop()
                return "tpl"
            tpl_depths[-1] -= 1
        return None

    while i < n:
        c = code[i]
        nxt = code[i + 1] if i + 1 < n else ""
        if state == "code":
            if c == "/" and nxt == "/":
                state = "lc"; i += 2; continue
            if c == "/" and nxt == "*":
                state = "bc"; i += 2; continue
            if c == "'":
                state = "sq"; out.append(" "); i += 1; continue
            if c == '"':
                state = "dq"; out.append(" "); i += 1; continue
            if c == "`":
                state = "tpl"; out.append(" "); i += 1; continue
            if tpl_depths and c in "{}":
                r = brace(c)
                out.append(" ")
                i += 1
                if r == "tpl":
                    state = "tpl"
                continue
            out.append(c); i += 1; continue
        if state == "lc":
            if c == "\n":
                state = "code"; out.append(c)
            i += 1; continue
        if state == "bc":
            if c == "*" and nxt == "/":
                state = "code"; i += 2; continue
            if c == "\n":
                out.append(c)
            i += 1; continue
        if state in ("sq", "dq"):
            quote = "'" if state == "sq" else '"'
            if c == "\\":
                i += 2; continue
            if c == quote:
                state = "code"
            if c == "\n":
                out.append(c)
            i += 1; continue
        if state == "tpl":
            if c == "\\":
                i += 2; continue
            if c == "`":
                state = "code"; i += 1; continue
            if c == "$" and nxt == "{":
                tpl_depths.append(0); state = "code"; out.append(" "); i += 2; continue
            if c == "\n":
                out.append(c)
            i += 1; continue
    return "".join(out)


def locals_of(code):
    names = set(LOCAL_RE.findall(code))
    for params in PARAMS_RE.findall(code):
        for part in params.split(","):
            m = re.match(r"\s*(?:\.\.\.)?([A-Za-z_$][\w$]*)", part)
            if m:
                names.add(m.group(1))
    names.update(ARROW_ONE_RE.findall(code))
    return names


def main():
    texts = {f.name: f.read_text(encoding="utf-8") for f in FILES}
    exports = {}   # name -> defining file (exported names only)
    exports_by_file = {}
    for name, text in texts.items():
        found = set(EXPORT_RE.findall(text))
        for lst in EXPORT_LIST_RE.findall(text):
            found.update(x.strip().split(" as ")[-1].strip() for x in lst.split(",") if x.strip())
        exports_by_file[name] = found
        for n in found:
            exports.setdefault(n, name)

    problems = []
    for f in FILES:
        if f.name in LEAF:
            continue
        text = texts[f.name]
        imported = {}
        for names, src in IMPORT_RE.findall(text):
            for nm in names.split(","):
                nm = nm.strip()
                if nm:
                    imported[nm] = Path(src).name
        # every import must be a real export of its target module
        for nm, src in sorted(imported.items()):
            if nm not in exports_by_file.get(src, set()):
                problems.append(f"{f.name}: imports '{nm}' from {src}, but {src} does not export it")
        body = strip_strings_comments(IMPORT_RE.sub("", text))
        local = locals_of(body)
        for nm, src in sorted(exports.items()):
            if src == f.name or nm in imported or nm in local:
                continue
            used = ("$(" in body) if nm == "$" else re.search(r"\b" + re.escape(nm) + r"\b", body)
            if used:
                problems.append(f"{f.name}: uses '{nm}' (defined in {src}) but does not import it")

    if problems:
        print("IMPORT PROBLEMS:")
        for p in problems:
            print(" ", p)
        return 1
    print(f"import check OK ({len(FILES)} modules)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
