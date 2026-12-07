const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = (process.env.TEST_URL || "http://127.0.0.1:3000/").replace(
  /\/?$/,
  "/",
);
const ids = [
  "school",
  "slide-puzzle",
  "robot-space",
  "railway",
  "hanoi",
  "color-classes",
  "motion-functions",
];
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const setsResponse = await page.goto(base + "sets.html");
    assert(setsResponse?.ok());
    const setsDocument = await setsResponse.text();
    await page.waitForFunction(
      (ids) =>
        ids.every(
          (id) =>
            document.querySelector(`[data-example="${id}"]`)?.dataset.ready ===
            "true",
        ),
      ids,
    );
    const school = page.locator('[data-example="school"]'),
      puzzle = page.locator('[data-example="slide-puzzle"]'),
      robot = page.locator('[data-example="robot-space"]');
    for (const [category, count] of [
      ["teachers", 3],
      ["subjects", 4],
      ["rooms", 5],
      ["students", 6],
    ]) {
      await school.locator(`[data-category="${category}"]`).click();
      await page.waitForFunction(
        (c) =>
          document.querySelector('[data-example="school"]').dataset
            .selection === c,
        category,
      );
      assert.equal(
        await school.locator(".selected [data-entity]").count(),
        count,
      );
    }
    assert.equal(await puzzle.locator(".puzzle-mini").count(), 24);
    assert.equal(await puzzle.locator(".unreachable").count(), 12);
    assert.equal(await puzzle.getAttribute("data-state"), "1203");
    await puzzle.getByRole("button", { name: "ピース 3", exact: true }).click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="slide-puzzle"]').dataset
          .state === "1230",
    );
    assert.equal(
      await puzzle.locator(".current").getAttribute("data-state"),
      "1230",
    );
    await puzzle.locator("[data-reset]").click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="slide-puzzle"]').dataset
          .state === "1203",
    );
    await robot.locator('[data-coordinate="r"]').fill("0.8");
    await robot.locator('[data-coordinate="r"]').dispatchEvent("input");
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="robot-space"]').dataset
          .radius === "0.8",
    );
    assert.equal(await robot.getAttribute("data-allowed"), "false");
    assert.equal(
      await robot.locator("[data-forbidden] rect").first().getAttribute("rx"),
      "0.8",
    );
    const railway = page.locator('[data-example="railway"]'),
      hanoi = page.locator('[data-example="hanoi"]'),
      colors = page.locator('[data-example="color-classes"]'),
      motion = page.locator('[data-example="motion-functions"]');
    for (const stage of [1, 2, 3, 0]) {
      await railway.locator(`[data-stage="${stage}"]`).click();
      await page.waitForFunction(
        (s) =>
          document.querySelector('[data-example="railway"]').dataset.stage ===
          String(s),
        stage,
      );
      assert.equal(await railway.locator("[data-station]").count(), 7);
    }
    for (const n of [1, 3, 2]) {
      await hanoi.locator(`[data-disks="${n}"]`).click();
      await page.waitForFunction(
        (n) =>
          document.querySelector('[data-example="hanoi"] [data-state-formula]')
            .dataset.renderedTex ===
          "(" + Array(n).fill(0).join(",") + ")",
        n,
      );
      assert.equal(await hanoi.locator("[data-node]").count(), 3 ** n);
      assert.equal(
        await hanoi.locator(".hanoi-graph line").count(),
        (3 ** (n + 1) - 3) / 2,
      );
    }
    await hanoi.locator('[data-node="22"]').focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="hanoi"]').dataset.state === "22",
    );
    await colors.locator('[data-mode="coarse"]').click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="color-classes"]').dataset
          .mode === "coarse",
    );
    assert.equal(await colors.locator("[data-group]").count(), 3);
    assert.equal(await colors.locator("[data-source]").count(), 5);
    await motion.locator("input").fill("1");
    await motion.locator("input").dispatchEvent("input");
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="motion-functions"]').dataset
          .time === "1",
    );
    assert.equal(
      await motion
        .locator('[data-motion="f_4"] [data-time-point]')
        .getAttribute("cy"),
      "150",
    );
    // Rapid input finishes on the last requested state, without altering other examples.
    await page.evaluate(() => {
      const root = document.querySelector('[data-example="school"]');
      for (const c of ["teachers", "subjects", "students", "rooms"])
        root.querySelector(`[data-category="${c}"]`).click();
    });
    await page.waitForFunction(
      () =>
        document.querySelector('[data-example="school"] [data-result]').dataset
          .renderedTex === String.raw`\{c_1,c_2,c_3,c_4,c_5\}`,
    );
    assert.equal(await puzzle.getAttribute("data-state"), "1203");
    assert.equal(await robot.getAttribute("data-radius"), "0.8");
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `overflow ${width}`,
      );
    }
    assert.deepEqual(await page.evaluate(() => SiteMath.errors), []);
    await page.evaluate(() => SiteMath.render(document.body));
    assert.equal(
      await page.locator('[data-tex]:not([data-math-state="ready"])').count(),
      0,
    );
    assert.equal(await page.locator('[data-mml-node="merror"]').count(), 0);
    // Diagram sizing must never overwrite the shared renderer's inline SVG styles.
    assert.equal(
      await motion
        .locator("p mjx-container svg")
        .first()
        .evaluate((el) => getComputedStyle(el).display),
      "inline",
    );
    for (const id of ids) {
      // Standalone page has no other example, proving no cross-example import is required.
      await page.goto(base + `assets/examples/${id}/index.html`);
      await page.waitForFunction(
        () => document.querySelector("[data-example]").dataset.ready === "true",
      );
      // Mount two more instances; dispose one while the other remains interactive.
      await page.evaluate(async (id) => {
        const { mount } = await import(`./view.js`);
        const a = document.createElement("div"),
          b = document.createElement("div");
        a.dataset.test = "a";
        b.dataset.test = "b";
        document.body.append(a, b);
        const first = await mount(a);
        await mount(b);
        // Start an update, then unmount while its MathJax work is queued.
        const button = a.querySelector("button:not(:disabled)");
        if (button) button.click();
        else
          a.querySelector("input").dispatchEvent(
            new Event("input", { bubbles: true }),
          );
        await Promise.resolve();
        first.destroy();
        await SiteMath.render(document.body);
        if (a.childElementCount || a.dataset.ready)
          throw new Error("Disposed example was updated");
        a.remove();
      }, id);
      assert.equal(await page.locator('[data-test="a"]').count(), 0);
      assert.equal(
        await page.locator('[data-test="b"]').getAttribute("data-ready"),
        "true",
      );
      const original = await page.locator("[data-example]").innerHTML();
      const clone = page.locator('[data-test="b"]');
      if (await clone.locator("button:not(:disabled)").count())
        await clone.locator("button:not(:disabled)").last().click();
      else {
        await clone
          .locator("input")
          .last()
          .fill(id === "robot-space" ? "0.7" : "0.9");
        await clone.locator("input").last().dispatchEvent("input");
      }
      await page.evaluate(() => SiteMath.render(document.body));
      assert.equal(
        await page.locator("[data-example]").innerHTML(),
        original,
        "instances must not interfere",
      );
      assert.equal(
        await page
          .locator("[id]")
          .evaluateAll(
            (nodes) => new Set(nodes.map((n) => n.id)).size === nodes.length,
          ),
        true,
      );
      await page
        .locator("[data-example]")
        .screenshot({ path: `/tmp/example-${id}.png` });
    }
    // Remove each complete integration block, and reject requests to its directory.
    for (const removed of ids) {
      await page.route(base + "sets.html", async (route) => {
        // Exercise each removal against the same page that was just validated.
        // A nested request here can block on the local file API's single worker.
        const body = setsDocument;
        const start = body.indexOf("        <!-- Example " + removed + ":");
        const end = body.indexOf("</script>", start) + 9;
        assert(start >= 0);
        await route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: body.slice(0, start) + body.slice(end),
        });
      });
      await page.route("**/examples/" + removed + "/**", (route) => {
        errors.push("Removed example was requested: " + removed);
        return route.abort();
      });
      await page.goto(base + "sets.html");
      await page.waitForFunction(
        (ids) =>
          ids.every(
            (id) =>
              document.querySelector(`[data-example="${id}"]`)?.dataset
                .ready === "true",
          ),
        ids.filter((id) => id !== removed),
      );
      assert.equal(
        await page.locator(`[data-example="${removed}"]`).count(),
        0,
      );
      assert.deepEqual(await page.evaluate(() => SiteMath.errors), []);
      await page.unroute(base + "sets.html");
      await page.unroute("**/examples/" + removed + "/**");
    }
    assert.deepEqual(errors, []);
    console.log(
      "PASS example interactions, independent instances, removal, standalone routes, responsive layout, math.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
