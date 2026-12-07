"""Assemble the static site and synthetic studio demo without serving local drafts."""

import argparse
from pathlib import Path
from shutil import copyfile, copytree

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_PAGES = (".nojekyll", "index.html", "sets.html", "fibers.html")
STUDIO_DEMO_FILES = (
    "app.js",
    "inspector.js",
    "lessons.js",
    "model.js",
    "panels.js",
    "registry.js",
    "render.js",
    "selection.js",
    "storage.js",
    "review-storage.js",
    "style.css",
)
DEMO_POLICY = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'"
)


def stage_demo(output):
    target = output / "studio-review"
    target.mkdir()
    source = ROOT / "studio"
    for name in STUDIO_DEMO_FILES:
        copyfile(source / name, target / name)

    html = (source / "index.html").read_text(encoding="utf-8")
    if html.count("<body>") != 1 or html.count("<head>") != 1:
        raise ValueError("Studio markup must have a single plain head and body")
    html = html.replace(
        "<head>",
        f'<head>\n    <meta http-equiv="Content-Security-Policy" content="{DEMO_POLICY}">',
    ).replace("<body>", "<body data-studio-review>")
    (target / "index.html").write_text(html, encoding="utf-8")
    copyfile(
        ROOT / "content-packages/authoring-studio/independent-review/fixture.json",
        target / "fixture.json",
    )


def build(output, review_results):
    if output.is_relative_to(ROOT / "assets"):
        raise ValueError("Output must be outside the assets source tree")
    if review_results and not (review_results / "results.json").is_file():
        raise ValueError("Review results must contain results.json")
    if review_results and output.is_relative_to(review_results):
        raise ValueError("Output must be outside the review results source tree")
    if output.exists() and (not output.is_dir() or any(output.iterdir())):
        raise ValueError("Output must be a new or empty directory")

    required = (
        *PUBLIC_PAGES[1:],
        "assets/vendor/mathjax-3.2.2/tex-svg.js",
        "assets/vendor/mathjax-3.2.2/LICENSE",
    )
    for relative in required:
        source = ROOT / relative
        if not source.is_file() or not source.stat().st_size:
            raise ValueError(f"Missing or empty publication input: {relative}")

    output.mkdir(parents=True, exist_ok=True)
    for name in PUBLIC_PAGES:
        copyfile(ROOT / name, output / name)
    copytree(ROOT / "assets", output / "assets")
    stage_demo(output)
    if review_results:
        copytree(review_results, output / "review-results")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--review-results", type=Path)
    args = parser.parse_args()
    try:
        build(
            args.output.resolve(),
            args.review_results.resolve() if args.review_results else None,
        )
    except (ValueError, OSError) as error:
        parser.exit(1, f"{error}\n")
