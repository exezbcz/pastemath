// npm test   Types at random into a field with formulas, and the same into a plain textarea where every formula is one letter.
// Text and caret have to agree after every key. A number starts from other random keys: node tests/typing.mjs 7
import * as playwright from "playwright";
import { readFileSync } from "node:fs";
import { PAGE } from "./page.mjs";

const [FORMULA, LETTER] = ["$x$", "¤"];
const KEYS = ["a", "b", " ", "c", "ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowRight", "ArrowRight", "Backspace", "Backspace", "Delete", "Shift+Enter", "Shift+ArrowLeft", "Shift+ArrowRight", "Meta+ArrowLeft", "Meta+ArrowRight", "paste"];
const [ROUNDS, STEPS, first] = [12, 40, Number(process.argv[2] ?? 1) * 1000];
const lib = readFileSync(new URL("../lib/pastemath.js", import.meta.url), "utf8");

const paste = (tab, text) => tab.evaluate((text) => {
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", text);
  const box = document.activeElement;
  if (box.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }))) box.setRangeText(text, box.selectionStart, box.selectionEnd, "end");
}, text);
const look = (tab) => tab.evaluate(() => { const box = document.querySelector("#plain"); return [box.value, box.selectionStart, box.selectionEnd]; });

const test = async (name) => {
  const browser = await playwright[name].launch().catch(() => null);
  if (!browser) return [`${name}: not on this Mac, NOT TESTED`];
  const lines = [];
  const [plain, field] = await Promise.all([0, 1].map(async () => {
    const tab = await browser.newPage();
    tab.on("pageerror", (e) => { lines.push(`  ERROR in the page: ${e.message}`); process.exitCode = 1; });
    await tab.route("http://pastemath.test/**", (r) => r.fulfill(r.request().url().endsWith("/lib.js") ? { contentType: "text/javascript", body: lib } : { contentType: "text/html; charset=utf-8", body: `${PAGE}<script type="module">import { pastemath } from "/lib.js"; window.off = pastemath();</script>` }));
    return tab;
  }));
  let same = 0;
  for (let seed = first; seed < first + ROUNDS; seed++) {
    let at = seed;
    const random = () => (at = (at * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const start = `q ${LETTER}${LETTER}\n${LETTER} w`;
    for (const [tab, text] of [[plain, start], [field, start.replaceAll(LETTER, FORMULA)]]) { await tab.goto("http://pastemath.test/"); await tab.waitForFunction("window.off"); await tab.focus("#plain"); await paste(tab, text); }
    const pressed = [];
    let good = true;
    for (let step = 0; step < STEPS && good; step++) {
      const key = KEYS[Math.floor(random() * KEYS.length)];
      pressed.push(key);
      await Promise.all(key === "paste" ? [paste(plain, LETTER), paste(field, FORMULA)] : [plain.keyboard.press(key), field.keyboard.press(key)]);
      const [[text, from, to], got] = await Promise.all([look(plain), look(field)]);
      // Without a formula left it is a plain textarea on both sides
      if (!text.includes(LETTER)) break;
      const long = (part) => part.replaceAll(LETTER, FORMULA);
      const want = [long(text), long(text.slice(0, from)).length, long(text.slice(0, to)).length];
      good = JSON.stringify(want) === JSON.stringify(got);
      if (!good) { process.exitCode = 1; lines.push(`  FAIL seed ${seed} after ${pressed.slice(-6).join(" ")}: ${JSON.stringify(got)}, should be ${JSON.stringify(want)}`); }
    }
    same += good;
  }
  lines.unshift(`${name} ${browser.version()}`, `  ${same} of ${ROUNDS} random runs type like a plain textarea`);
  await browser.close();
  return lines;
};
const all = await Promise.all(["chromium", "webkit", "firefox"].map(test));
for (const lines of all) console.log(lines.join("\n"));
if (all.every((lines) => lines[0].endsWith("NOT TESTED"))) throw new Error("No browser started, so nothing was tested. Run: npx playwright install chromium webkit");
