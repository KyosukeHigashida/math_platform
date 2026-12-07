"""Stage only the studio UI, in-memory adapter, and synthetic fixture for Pages."""
import sys
from pathlib import Path
from shutil import copyfile

target = Path(sys.argv[1]) / "studio-review"
target.mkdir(exist_ok=False)
for name in ("app.js", "model.js", "panels.js", "registry.js", "render.js", "storage.js", "review-storage.js", "style.css"):
    copyfile(Path("studio") / name, target / name)

html = Path("studio/index.html").read_text()
policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'"
assert html.count("<body>") == 1 and html.count("<head>") == 1
html = html.replace("<head>", f'<head>\n    <meta http-equiv="Content-Security-Policy" content="{policy}">')
(target / "index.html").write_text(html.replace("<body>", "<body data-studio-review>"))
copyfile("content-packages/authoring-studio/independent-review/fixture.json", target / "fixture.json")
