// npm test   Does the same thing to a page without pastemath and with it, in every browser Playwright has on this Mac.
import * as playwright from "playwright";
import { readFileSync } from "node:fs";

const PAGE = `<!doctype html><meta name="viewport" content="width=device-width"><p>REPLACE: the page that has the problem</p>`;

/** Each case does what a hand would do and returns what came out. `fixed` is what it has to be with pastemath. */
const cases = {
  "REPLACE: what the hand does": { run: (tab) => tab.locator("p").innerText(), fixed: "REPLACE: the page that has the problem" },
};

const lib = readFileSync(new URL("../lib/pastemath.js", import.meta.url), "utf8");
const start = `<script type="module">import { pastemath } from "/lib.js"; window.off = pastemath();</script>`;
for (const name of ["chromium", "webkit", "firefox"]) {
  const browser = await playwright[name].launch().catch(() => null);
  if (!browser) { console.log(`${name}: not on this Mac, NOT TESTED`); continue; }
  console.log(`${name} ${browser.version()}`);
  for (const [what, { run, fixed }] of Object.entries(cases)) {
    const got = [];
    for (const on of [false, true]) {
      const tab = await browser.newPage({ viewport: { width: 800, height: 600 } });
      tab.on("pageerror", (e) => { console.error(e); process.exitCode = 1; });
      // Modules don't load from a file, so Playwright itself answers for a made-up address. Nothing leaves this Mac.
      await tab.route("http://pastemath.test/**", (r) => r.fulfill(r.request().url().endsWith("/lib.js") ? { contentType: "text/javascript", body: lib } : { contentType: "text/html", body: PAGE + (on ? start : "") }));
      await tab.goto("http://pastemath.test/"); if (on) await tab.waitForFunction("window.off");
      got.push(await run(tab)); await tab.close();
    }
    const good = JSON.stringify(got[1]) === JSON.stringify(fixed); if (!good) process.exitCode = 1;
    console.log(`  ${good ? "ok  " : "FAIL"} ${what}: without ${JSON.stringify(got[0])}, with ${JSON.stringify(got[1])}${good ? "" : `, should be ${JSON.stringify(fixed)}`}`);
  }
  await browser.close();
}
