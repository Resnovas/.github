"""Ground-truth inventory of Effect-TS API surface in a checkout.

Lists HttpApi/HttpApiGroup/HttpApiEndpoint, HttpRouter routes, cluster
Entity/Rpc, RpcGroup, Workflow/Activity definitions and their client
consumers, plus Context.Tag / Effect.Service service tags. Regex-based on
purpose: it is a hand-checkable baseline, not a parser.

Usage: python3 -I effect_endpoints.py <repo-root> > out.json
"""
import json
import os
import re
import sys

ROOT = sys.argv[1]
SKIP = ("node_modules", "externals", "dist", "coverage", "examples", ".nx", "tmp")

PATTERNS = {
    "http_api": re.compile(r"HttpApi\.make\(\s*['\"`]([^'\"`]+)"),
    "http_group": re.compile(r"HttpApiGroup\.make\(\s*['\"`]([^'\"`]+)"),
    "http_endpoint": re.compile(r"HttpApiEndpoint\.(get|post|put|patch|del|delete|head|options)\(\s*([^,]+),\s*([^)\n]+)"),
    "http_router_route": re.compile(r"HttpRouter\.(get|post|put|patch|del|all|head|options)\(\s*[^,]+,\s*([^,]+),"),
    "http_api_client": re.compile(r"HttpApiClient\.(make|endpoint|group)\("),
    "entity": re.compile(r"Entity\.make\(\s*['\"`]([^'\"`]+)"),
    "rpc": re.compile(r"Rpc\.make\(\s*['\"`]([^'\"`]+)"),
    "rpc_group": re.compile(r"RpcGroup\.make\("),
    "workflow": re.compile(r"Workflow\.make\(\s*\{\s*name:\s*['\"`]([^'\"`]+)"),
    "activity": re.compile(r"Activity\.make(?:<[^>]*>)?\(\s*\{\s*name:\s*([^,\n]+)", re.S),
    "entity_client": re.compile(r"(\w+)\.client\b"),
    "context_tag": re.compile(r"(?:Context\.Tag|Context\.GenericTag)(?:<[^>]*>)?\(\s*['\"`]([^'\"`]+)"),
    "effect_service": re.compile(r"Effect\.Service<[^>]+>\(\)\(\s*['\"`]([^'\"`]+)"),
}

rows = []
for dirpath, dirnames, filenames in os.walk(ROOT):
    rel_dir = os.path.relpath(dirpath, ROOT)
    dirnames[:] = [d for d in dirnames if d not in SKIP and not d.startswith(".")]
    for name in filenames:
        if not name.endswith((".ts", ".tsx")) or name.endswith(".d.ts"):
            continue
        path = os.path.normpath(os.path.join(rel_dir, name))
        with open(os.path.join(dirpath, name), encoding="utf-8", errors="replace") as handle:
            text = handle.read()
        is_test = ".spec." in name or ".test." in name or "/tests/" in "/" + path
        for kind, pattern in PATTERNS.items():
            for match in pattern.finditer(text):
                line = text.count("\n", 0, match.start()) + 1
                rows.append({
                    "kind": kind,
                    "file": path,
                    "line": line,
                    "test": is_test,
                    "groups": [g.strip() for g in match.groups()],
                })

summary = {}
for row in rows:
    key = row["kind"] + (":test" if row["test"] else ":src")
    summary[key] = summary.get(key, 0) + 1
json.dump({"summary": dict(sorted(summary.items())), "rows": rows}, sys.stdout, indent=1)
