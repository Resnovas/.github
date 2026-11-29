"""Count cl100k_base tokens and bytes for each file argument (proxy for agent context)."""
import sys
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
for path in sys.argv[1:]:
    with open(path, encoding="utf-8", errors="replace") as handle:
        text = handle.read()
    print(f"{len(enc.encode(text, disallowed_special=()))}\t{len(text.encode())}\t{path}")
