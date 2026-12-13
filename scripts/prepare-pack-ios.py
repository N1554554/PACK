#!/usr/bin/env python3
"""Assemble PACK's native WebView bundle from the tracked release checkout."""
import json
import shutil
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]).resolve()
ASSET_DIRS = {"galaxies", "permafrost", "ash-avarice", "events"}
ASSET_TYPES = {".html", ".js", ".css", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".gif", ".ico", ".wav", ".mp3", ".ogg", ".json", ".woff", ".woff2"}
REQUIRED = {
    "index.html", "account-deletion.js", "apple-purchases.js", "guild-ui.js",
    "planetary-worldseeds.js", "crew-operations.js", "permafrost/content.js",
    "permafrost/gameplay.js", "carrier.png", "pack-luck-potion.png",
    "quick-match.webp", "ranked.webp", "unranked.webp", "PACK STARTUP.wav",
}
BASE = "ad854810a0fa8d119114b5ff2a963ca3d09eeb2d"
NATIVE = "9012e1927d375b26d0a2fdc430c9ffe1e3e41566"
PAYMENTS = "133abc33e4bc47871dc70371d5b77293825a65f9"


def command(*args):
    return subprocess.check_output(["git", "-C", str(ROOT), *args])


class LocalRefs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "link":
            value = a.get("href")
        elif tag in {"script", "img", "source", "video", "audio", "iframe"}:
            value = a.get("src")
        else:
            return
        if not value:
            return
        p = urlsplit(value)
        if not p.scheme and not p.netloc and p.path:
            self.refs.add(p.path.removeprefix("./").lstrip("/"))


def update(content, old, new):
    if content.count(old) != 1:
        raise SystemExit("Unexpected app source: " + old)
    return content.replace(old, new, 1)


tracked = {p for p in command("ls-tree", "-r", "-z", "--name-only", "HEAD").decode().split("\0") if p}
paths = {
    p for p in tracked
    if Path(p).suffix.lower() in ASSET_TYPES
    and (len(Path(p).parts) == 1 or Path(p).parts[0] in ASSET_DIRS)
    and p != "PACK-AppIcon.png"
}
missing = REQUIRED - paths
if missing:
    raise SystemExit("Required PACK bundle files absent: " + ", ".join(sorted(missing)))
if OUT.exists() and any(OUT.iterdir()):
    raise SystemExit("Use a clean PACK build directory")
for p in sorted(paths):
    target = OUT / p
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(ROOT / p, target)

index = OUT / "index.html"
content = index.read_text(encoding="utf-8")
for marker in ("Only Standard Packs are available", 'id="pack-retire-frozen-event"', "rebirth-20261212-v1"):
    if marker not in content:
        raise SystemExit("Expected current gameplay marker absent: " + marker)
content = update(content, "<head>", '<head><meta name="pack-native-ios" content="true">')
content = update(content, '<script src="account-deletion.js?v=20261212-delete1"></script>',
                 '<script src="account-deletion.js?v=20261212-delete1"></script>\n<script src="apple-purchases.js?v=1"></script>')
content = update(content, "async function cloudFlush(force=false){",
                 "async function cloudFlush(force=false){\n if(window.packCachedPreview)return false;")
content = update(content, " packMountAccountDeletion(root.firstElementChild,user.id);\n const out=$('onContent');",
                 " packMountAccountDeletion(root.firstElementChild,user.id);\n window.packMountAppleStore?.(root.firstElementChild,user.id);\n const out=$('onContent');")
parser = LocalRefs()
parser.feed(content)
if parser.refs - paths:
    raise SystemExit("Missing local HTML dependencies: " + ", ".join(sorted(parser.refs - paths)))
index.write_text(content, encoding="utf-8")
manifest = {
    "release": command("rev-parse", "HEAD").decode().strip(),
    "gameplayBase": BASE,
    "storeKitBase": NATIVE,
    "purchaseClientBase": PAYMENTS,
    "webFileCount": len(paths),
}
(OUT / "pack-build.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print("PACK build manifest:", json.dumps(manifest))
