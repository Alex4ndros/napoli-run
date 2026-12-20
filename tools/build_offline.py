"""Rebuild the downloadable Napoli Run HTML from the playable dist directory."""
import argparse
import base64
import zipfile
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
MIME = {".js": "text/javascript", ".json": "application/json", ".jpg": "image/jpeg", ".webp": "image/webp",
        ".mp3": "audio/mpeg", ".wav": "audio/wav"}


def embed(match):
    asset = DIST / match["path"]
    data = base64.b64encode(asset.read_bytes()).decode("ascii")
    return f'{match["quote"]}data:{MIME[asset.suffix]};base64,{data}{match["quote"]}'


def build():
    html = (DIST / "index.html").read_text(encoding="utf-8")
    css = (DIST / "style.css").read_text(encoding="utf-8")
    game = (DIST / "game.js").read_bytes().decode("utf-8")
    game = re.sub(r"""(?P<quote>['"])\./(?P<path>(?:(?:assets|vendor)/[^'"]+|(?:characters|course|voices)\.js))(?P=quote)""", embed, game)
    html = html.replace('<link rel="stylesheet" href="style.css">', f"<style>{css}</style>")
    html = re.sub(r'<script type="module" src="game\.js(?:\?v=[^" ]+)?"></script>',
                  lambda _: f'<script type="module">{game}</script>', html, count=1)
    return html.encode("utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify the checked-in HTML without writing it")
    parser.add_argument("--zip", action="store_true", help="Prepare the Android download outside the repo")
    args = parser.parse_args()
    output = ROOT / "NAPOLI-RUN.html"
    game = build()
    if args.check:
        if not output.exists() or output.read_bytes() != game:
            raise SystemExit("NAPOLI-RUN.html non aggiornato")
        print("HTML offline verificato")
    else:
        output.write_bytes(game)
    if args.zip:
        bundle = ROOT.parent / "napoli-run-lavorazione" / "outputs" / "NAPOLI-RUN.zip"
        bundle.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(bundle, "w") as archive:
            archive.writestr(zipfile.ZipInfo(output.name), game, compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(bundle) as archive:
            if archive.namelist() != [output.name] or archive.read(output.name) != game:
                raise SystemExit("Contenuto ZIP errato")
        print(bundle)


if __name__ == "__main__":
    main()
