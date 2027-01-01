// npm test   Does the same thing to a page without pastemath and with it, in every browser Playwright has on this Mac.
import * as playwright from "playwright";
import { readFileSync } from "node:fs";
import { MATRIX, PAGE, QUADRATIC } from "./page.mjs";

const LINE = "The roots of $ax^2+bx+c=0$ for any real $x$ are:";
const ANSWER = `${LINE}\n\n$$${QUADRATIC}$$`;

/** Selects from the start of one element to the end of another, and presses the keys to copy. */
const copy = async (tab, from, to = from) => {
  await tab.evaluate(([from, to]) => {
    document.activeElement?.blur();
    const range = document.createRange();
    range.setStartBefore(document.querySelector(from));
    range.setEndAfter(document.querySelector(to));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }, [from, to]);
  await tab.keyboard.press("Meta+c");
};
const paste = async (tab, into) => {
  await tab.click(into);
  await tab.keyboard.press("Meta+v");
};
const press = async (tab, ...keys) => { for (const key of keys) await tab.keyboard.press(key); };
const value = (tab, field) => tab.evaluate((field) => document.querySelector(field).value ?? document.querySelector(field).innerText, field);
/** How many formulas can be seen in the fields. */
const drawn = (tab) => tab.evaluate(() => [...document.querySelectorAll("[data-pastemath=field] [data-pastemath]")].filter((f) => f.getBoundingClientRect().height > 8 && f.querySelector(".katex-html, math")).length);
/** Pastes made-up clipboard data, for what no hand can put there. */
const drop = (tab, field, data) => tab.evaluate(([field, data]) => {
  const clipboardData = new DataTransfer();
  for (const [type, text] of Object.entries(data)) clipboardData.setData(type, text);
  document.querySelector(field).focus();
  document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
}, [field, data]);

/** Drags with the real mouse from the start of one element to the end of another. `part` ends the drag earlier. */
const drag = async (tab, from, to = from, part = 1) => {
  const ends = await tab.evaluate(([from, to]) => {
    const [a, z] = [document.createRange(), document.createRange()]; a.selectNodeContents(document.querySelector(from)); z.selectNodeContents(document.querySelector(to));
    const [first, last] = [a.getClientRects()[0], [...z.getClientRects()].at(-1)]; return [first.left + 1, first.top + first.height / 2, last.right + 3, last.top + last.height / 2];
  }, [from, to]);
  await tab.mouse.move(ends[0], ends[1]); await tab.mouse.down();
  await tab.mouse.move(ends[0] + (ends[2] - ends[0]) * part, ends[3], { steps: 8 });
  await tab.waitForTimeout(80);
};
/** What of the outline can be seen: how many shapes, the colour of the browser's own, and whether every formula that is touched is in it as a whole. */
const outline = (tab) => tab.evaluate(() => {
  const path = document.querySelector("[data-pastemath-outline] path"), range = getSelection().rangeCount ? getSelection().getRangeAt(0) : null;
  const own = getComputedStyle(document.querySelector("#line"), "::selection").backgroundColor;
  if (!path) return [0, own];
  const at = path.getScreenCTM().inverse(), inside = (x, y) => path.isPointInFill(new DOMPoint(x, y).matrixTransform(at));
  const boxes = [...document.querySelectorAll("#answer .katex-html")].filter((f) => range.intersectsNode(f)).flatMap((f) => [...f.querySelectorAll(".base")]).map((b) => b.getBoundingClientRect());
  return [path.getAttribute("d").split("M").length - 1, own, boxes.length > 0 && boxes.every((b) => [[b.left + 1, b.top + 1], [b.right - 1, b.bottom - 1]].every(([x, y]) => inside(x, y)))];
});
/** A page with its own colours for a selection. */
const yellow = (tab) => tab.addStyleTag({ content: "::selection{background:rgb(255,220,0);color:rgb(255,0,0)}" });
/** Whether an eye could tell two pictures apart. Browsers round colours a little differently when something lies on top. */
const differ = (tab, ...pictures) => tab.evaluate(async (pictures) => {
  const [a, b] = await Promise.all(pictures.map(async (picture) => {
    const image = new Image(); image.src = `data:image/png;base64,${picture}`; await image.decode();
    const context = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d"); context.drawImage(image, 0, 0); return context.getImageData(0, 0, image.width, image.height).data;
  }));
  return a.length !== b.length || a.some((value, i) => Math.abs(value - b[i]) > 6);
}, pictures);
const HIDDEN = "rgba(0, 0, 0, 0)";

/** Each case does what a hand would do and returns what came out. `fixed` is what it has to be with pastemath. */
const cases = {
  "copy an answer, paste it into the chat box": {
    run: async (tab) => { await copy(tab, "#line", ".katex-display"); await paste(tab, "#chat"); return [await value(tab, "#chat"), await drawn(tab)]; },
    fixed: [ANSWER, 3],
  },
  "the page gets the LaTeX, Enter sends it, and the box is empty and ready again": {
    run: async (tab) => {
      await tab.click("#chat"); await tab.keyboard.type("Why? "); await copy(tab, "#line"); await tab.click("#chat"); await press(tab, "End", "Meta+v"); await tab.keyboard.type(" Explain.");
      const state = await tab.locator("#state").innerText();
      await press(tab, "Enter"); await tab.keyboard.type("Next");
      return [state, JSON.parse(await tab.locator("#sent").innerText()), await value(tab, "#chat"), await tab.locator("[data-pastemath=field]").count()];
    },
    fixed: [`Why? ${LINE} Explain.`, [`Why? ${LINE} Explain.`], "Next", 0],
  },
  "one Backspace takes a whole formula, undo brings it back, redo takes it again": {
    run: async (tab) => {
      const seen = [];
      const look = async () => seen.push([(await value(tab, "#chat")).slice(-9), await drawn(tab)]);
      await copy(tab, "#line", ".katex-display"); await paste(tab, "#chat"); await press(tab, "Backspace"); await look(); await press(tab, "Meta+z"); await look(); await press(tab, "Meta+Shift+z"); await look();
      return seen;
    },
    fixed: [["x$ are:\n\n", 2], ["c}}{2a}$$", 3], ["x$ are:\n\n", 2]],
  },
  "type in the middle, with new lines": {
    run: async (tab) => { await copy(tab, "#line"); await paste(tab, "#chat"); await press(tab, ...Array(6).fill("ArrowLeft"), "Backspace", "Shift+Enter", "a", "Shift+Enter", "Shift+Enter", "b", "ArrowRight", "c"); return [await value(tab, "#chat"), await drawn(tab)]; },
    fixed: [LINE.replace(" $x$ are:", "\na\n\nb$x$c are:"), 2],
  },
  "a price beside a formula stays a price": {
    run: async (tab) => { await copy(tab, ".katex-display", "#after"); await paste(tab, "#plain"); return [await value(tab, "#plain"), await drawn(tab)]; },
    fixed: [`$$${QUADRATIC}$$\n\nIt costs $5 to try.`, 1],
  },
  "dollars that would read as a formula get a backslash": {
    run: async (tab) => { await tab.evaluate(() => (document.querySelector("#after").textContent = "Pay 5$ or 6$, or $x$.")); await copy(tab, ".katex-display", "#after"); await paste(tab, "#plain"); return [(await value(tab, "#plain")).split("\n").pop(), await drawn(tab)]; },
    fixed: ["Pay 5$ or 6$, or \\$x\\$.", 1],
  },
  "code stays code, a matrix keeps its backslashes": {
    run: async (tab) => { await copy(tab, "pre", "#matrix"); await paste(tab, "#plain"); return [await value(tab, "#plain"), await drawn(tab)]; },
    fixed: [`let $a = 1;\n\n$${MATRIX}$`, 1],
  },
  "half a formula copies whole": {
    run: async (tab) => {
      await tab.evaluate(() => { const at = document.querySelectorAll(".katex-display .mord.mathnormal"); getSelection().setBaseAndExtent(at[1].firstChild, 0, document.querySelector("#after").firstChild, 8); });
      await press(tab, "Meta+c"); await paste(tab, "#plain"); return value(tab, "#plain");
    },
    fixed: `$$${QUADRATIC}$$\n\nIt costs`,
  },
  "words without a formula are left to the browser": {
    run: async (tab) => { await copy(tab, "#words"); await paste(tab, "#plain"); await tab.keyboard.type("!"); return [(await value(tab, "#plain")).trim(), await tab.locator("[data-pastemath=field]").count()]; },
    fixed: ["Only words.!", 0], same: true,
  },
  "an editor gets the LaTeX as text": {
    run: async (tab) => { await copy(tab, "#line"); await paste(tab, "#rich"); return (await value(tab, "#rich")).trim().replaceAll("\xa0", " "); },
    fixed: LINE,
  },
  "copy and cut inside of the box, and paste into another one": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#chat"); await press(tab, "Meta+a", "Meta+x"); const left = await value(tab, "#chat"); await paste(tab, "#plain"); await press(tab, "Meta+a", "Meta+c", "ArrowRight", "Meta+v");
      return [left, await value(tab, "#plain"), await drawn(tab)];
    },
    fixed: ["", LINE + LINE, 4],
  },
  "a full box: what is too long stays with the browser": {
    run: async (tab) => { await copy(tab, "#line"); await paste(tab, "#short"); return [(await value(tab, "#short")).length <= 20, await tab.locator("[data-pastemath=field]").count()]; },
    fixed: [true, 0], same: true,
  },
  "a full box with formulas: pasting and typing stop where the page says": {
    run: async (tab) => {
      await tab.evaluate(() => (document.querySelector("#short").maxLength = 60)); await copy(tab, "#line"); await paste(tab, "#short"); await press(tab, "Meta+v"); const after = await value(tab, "#short");
      await tab.keyboard.type("abc"); await press(tab, "Shift+Enter"); return [after, (await value(tab, "#short")) === after];
    },
    fixed: [(LINE + LINE).slice(0, 60), true],
  },
  "a box that is locked later keeps its text": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#plain"); const before = await value(tab, "#plain");
      await tab.evaluate(() => (document.querySelector("#plain").readOnly = true)); await tab.waitForTimeout(50);
      // WebKit goes back a page on Backspace when nothing is editable, so that one is stopped after everyone has seen the key
      if (tab.context().browser().browserType().name() === "webkit") await tab.evaluate(() => addEventListener("keydown", (e) => e.key === "Backspace" && e.preventDefault()));
      await press(tab, "Backspace", "Meta+z", "Meta+v", "Meta+a", "Backspace", "Meta+x", "a", "Enter"); return (await value(tab, "#plain")) === before;
    },
    fixed: true, same: true,
  },
  "a box with a fixed height keeps it, a growing one grows and shrinks back": {
    run: async (tab) => {
      const high = (field) => tab.evaluate((field) => document.querySelector(field).offsetHeight, field);
      const before = [await high("#fixed"), await high("#chat")];
      await copy(tab, "#line", ".katex-display"); await paste(tab, "#fixed"); await paste(tab, "#chat");
      const during = [await high("#fixed"), await high("#chat")];
      await press(tab, "Meta+a", "Backspace"); const after = await high("#chat");
      return [during[0] === before[0], during[1] > before[1] + 30, after === before[1]];
    },
    fixed: [true, true, true],
  },
  "the page changes the text while the focus is elsewhere": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#chat"); await tab.focus("#send");
      await tab.evaluate(() => setDraft("Only $x$ left")); await tab.waitForTimeout(100); const at = await tab.evaluate(() => document.activeElement.id); const some = [await value(tab, "#chat"), await drawn(tab)];
      await tab.evaluate(() => setDraft("")); await tab.waitForTimeout(100); return [at, ...some, await tab.evaluate(() => document.activeElement.id), await value(tab, "#chat"), await tab.locator("[data-pastemath=field]").count()];
    },
    fixed: ["send", "Only $x$ left", 1, "send", "", 0],
  },
  "a page without React empties the box while the focus is elsewhere": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#plain"); await tab.focus("#send");
      return tab.evaluate(() => { const box = document.querySelector("#plain"), at = []; for (const text of ["Only $x$ left", ""]) { box.value = text; at.push(document.activeElement.id); } box.focus(); return [...at, box.value]; });
    },
    fixed: ["send", "send", ""], same: true,
  },
  "the page sees one focus, one blur and one change": {
    run: async (tab) => {
      await tab.evaluate(() => { window.seen = []; for (const type of ["focusin", "focusout", "change"]) document.addEventListener(type, (e) => e.target.id === "plain" && seen.push(type)); });
      await copy(tab, "#line"); await paste(tab, "#plain"); await tab.keyboard.type("a"); await tab.focus("#send"); return tab.evaluate(() => seen);
    },
    fixed: ["focusin", "change", "focusout"], same: true,
  },
  "the page reads and moves the caret": {
    run: async (tab) => { await copy(tab, "#line"); await paste(tab, "#plain"); return tab.evaluate(() => { const box = document.querySelector("#plain"); const end = box.selectionStart; box.setSelectionRange(4, 9); return [end, box.selectionStart, box.selectionEnd]; }); },
    fixed: [LINE.length, 4, 9],
  },
  "Tab goes on to the next field, and back": {
    run: async (tab) => {
      const at = () => tab.evaluate(() => document.activeElement.id || document.activeElement.previousElementSibling?.id);
      await copy(tab, "#line"); await paste(tab, "#fixed"); await press(tab, "Tab"); const next = await at(); await press(tab, "Shift+Tab"); return [next, await at()];
    },
    fixed: ["short", "fixed"], same: true,
  },
  "nothing from the clipboard gets into the page but math": {
    run: async (tab) => {
      const bad = `<math onclick="bad=1"><semantics><mrow><mi onmouseover="bad=1" style="position:fixed">y</mi><a href="javascript:bad=1"><mi>z</mi></a><mtext><img src=x onerror="bad=1"></mtext></mrow></semantics></math>`;
      await drop(tab, "#plain", { "text/plain": "$y$", "text/html": `<span data-pastemath='${bad.replaceAll("'", "&#39;")}'>$y$</span><img src=x onerror="bad=1">` }); await tab.waitForTimeout(100);
      return tab.evaluate(() => [window.bad ?? 0, document.querySelector("[data-pastemath=field] math")?.outerHTML.replace(/ xmlns="[^"]*"/, "") ?? null]);
    },
    fixed: [0, "<math><mrow><mi>y</mi><mtext></mtext></mrow></math>"],
  },
  "LaTeX that nothing can draw stays text, and so do dollars": {
    run: async (tab) => { for (const text of ["$\\nothing{$ and $5, $10", "$$ $$ $", "\\(", "$" + "x".repeat(50_000)]) await drop(tab, "#plain", { "text/plain": text }); return tab.locator("[data-pastemath=field]").count(); },
    fixed: 0, same: true,
  },
  "LaTeX from elsewhere, with `render`": {
    options: `{ render: (tex, element) => { if (tex.includes("oops")) throw new Error("no"); element.innerHTML = "<span class=katex-html>" + tex.length + "</span>"; } }`,
    run: async (tab) => {
      await drop(tab, "#plain", { "text/plain": "the $n$th \\(a+b\\) and \\[c\\]" }); const math = await drawn(tab);
      await drop(tab, "#fixed", { "text/plain": "echo $HOME:$PATH costs $5 or $6, $oops$" }); return [math, await drawn(tab)];
    },
    fixed: [3, 3],
  },
  "turned off, the box is as it was, with the LaTeX in it": {
    run: async (tab) => {
      const look = () => tab.evaluate(() => document.querySelector("#plain").outerHTML); const before = await look();
      await copy(tab, "#line"); await paste(tab, "#plain"); await tab.evaluate(() => window.off?.()); const after = await look(); await tab.keyboard.type("!");
      return [before === after, await value(tab, "#plain"), await tab.locator("[data-pastemath]").count()];
    },
    fixed: [true, `${LINE}!`, 0],
  },
  "the page changes the text and the selection with a textarea's own methods": {
    run: async (tab) => {
      const box = (does) => tab.evaluate(`(() => { const box = document.querySelector("#plain"); ${does}; return [box.selectionStart, box.selectionEnd]; })()`), seen = [];
      await copy(tab, "#line"); await paste(tab, "#plain"); if (!(await value(tab, "#plain")).startsWith(LINE)) await tab.evaluate((line) => (document.querySelector("#plain").value = line), LINE);
      seen.push(await box(`box.setRangeText("Y", 0, 0, "end")`)); await tab.keyboard.type("!"); seen.push(await box(`box.setSelectionRange(5, 2)`), await box(`box.setSelectionRange(0, 6); box.setRangeText("So the", 2, 5)`), await box(`box.setRangeText("Z")`), await box(`box.setRangeText("ab", 1, 1, "select")`));
      return [seen, await value(tab, "#plain")];
    },
    fixed: [[[1, 1], [2, 2], [0, 9], [0, 1], [1, 3]], `Zab${LINE.slice(4)}`], same: true,
  },
  "a page that refuses a letter is asked": {
    run: async (tab) => { await tab.evaluate(() => document.querySelector("#plain").addEventListener("beforeinput", (e) => e.data === "q" && e.preventDefault())); await copy(tab, "#line"); await paste(tab, "#plain"); await tab.keyboard.type("qaq"); return /[^q]a$/u.test(await value(tab, "#plain")); },
    fixed: true, same: true,
  },
  "a form that is locked as a whole": {
    run: async (tab) => {
      await tab.evaluate(() => { const box = document.querySelector("#plain").parentElement, form = document.createElement("fieldset"); box.replaceWith(form); form.append(box); });
      await copy(tab, "#line"); await paste(tab, "#plain"); const before = await value(tab, "#plain"); await tab.evaluate(() => (document.querySelector("fieldset").disabled = true)); await tab.waitForTimeout(50);
      await press(tab, "Meta+v", "a"); return (await value(tab, "#plain")) === before;
    },
    fixed: true, same: true,
  },
  "a hidden formula is not copied": {
    run: async (tab) => { await tab.evaluate(() => (document.querySelector("#line .katex").style.display = "none")); await copy(tab, "#line"); await paste(tab, "#plain"); return value(tab, "#plain"); },
    fixed: LINE.replace("$ax^2+bx+c=0$ ", ""),
  },
  "LaTeX that ends with a space of its own": {
    run: async (tab) => { await tab.evaluate(() => (document.querySelector("#line annotation").textContent = "x\\ ")); await copy(tab, "#line"); await paste(tab, "#plain"); return [await value(tab, "#plain"), await drawn(tab)]; },
    fixed: [LINE.replace("ax^2+bx+c=0", "x"), 2],
  },
  "a copy from the box shows on a page that doesn't know the formula": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#plain"); await press(tab, "Meta+a");
      const data = await tab.evaluate(() => { const clipboardData = new DataTransfer(); document.activeElement.dispatchEvent(new ClipboardEvent("copy", { clipboardData, bubbles: true, cancelable: true })); return Object.fromEntries([...clipboardData.types].map((type) => [type, clipboardData.getData(type)])); });
      const on = await tab.evaluate(() => "off" in window); await tab.reload(); if (on) await tab.waitForFunction("window.off"); await tab.evaluate(() => document.querySelector("#answer").remove()); await drop(tab, "#plain", data);
      return [await value(tab, "#plain"), await drawn(tab)];
    },
    fixed: [LINE, 2],
  },
  "LaTeX with brackets: rows with their own height, and brackets that never close": {
    options: "{ render: (tex, element) => (element.textContent = tex) }",
    run: async (tab) => {
      await drop(tab, "#plain", { "text/plain": "a \\[x \\\\[2pt] y\\] b \\(z\\)" }); const shown = await tab.evaluate(() => [...document.querySelectorAll("[data-pastemath=field] [data-pastemath]")].map((f) => f.textContent));
      const ms = await tab.evaluate((text) => { const clipboardData = new DataTransfer(); clipboardData.setData("text/plain", text); const box = document.querySelector("#fixed"), start = performance.now(); box.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true })); return performance.now() - start; }, "\\(".repeat(64000) + "\\[".repeat(64000));
      return [shown, ms < 300 || Math.round(ms)];
    },
    fixed: [["x \\\\[2pt] y", "z"], true],
  },
  "click on a formula in the box: the caret goes beside it, and select all stays in the box": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#plain"); const seen = [], first = tab.locator("[data-pastemath=field] [data-pastemath] .katex-html").first();
      const click = async (part, clickCount = 1) => { const { x, y, width, height } = await first.boundingBox({ timeout: 1000 }); await tab.mouse.click(x + width * part, y + height / 2, { clickCount }); };
      await click(0.8); await tab.keyboard.type("!"); seen.push(await value(tab, "#plain")); await click(0.2); await tab.keyboard.type("?"); seen.push(await value(tab, "#plain"));
      await click(0.7, 2); await tab.keyboard.type("y"); seen.push(await value(tab, "#plain")); await click(0.5); await press(tab, "Meta+a"); await tab.keyboard.type("new"); seen.push(await value(tab, "#plain"));
      return seen;
    },
    fixed: [LINE.replace("=0$", "=0$!"), LINE.replace("$ax", "?$ax").replace("=0$", "=0$!"), LINE.replace("$ax^2+bx+c=0$", "?y!"), "new"],
  },
  "double click on a formula in the page copies it": {
    run: async (tab) => {
      const seen = [];
      for (const [x, y] of [[0.5, 0.25], [0.75, 0.3], [0.1, 0.5]]) {
        const box = await tab.locator(".katex-display .katex-html").boundingBox(); await tab.mouse.dblclick(box.x + box.width * x, box.y + box.height * y); await tab.keyboard.press("Meta+c");
        await tab.evaluate(() => (document.querySelector("#plain").value = "")); await paste(tab, "#plain"); seen.push(await value(tab, "#plain")); await tab.waitForTimeout(500);
      }
      return seen;
    },
    fixed: Array(3).fill(`$$${QUADRATIC}$$`),
  },
  "undo and redo when the only formula comes and goes": {
    run: async (tab) => {
      const seen = [], look = async () => seen.push([await value(tab, "#plain"), await drawn(tab)]);
      await tab.click("#plain"); await tab.keyboard.type("so "); await drop(tab, "#plain", { "text/plain": "$x$" }); await press(tab, "Backspace"); await look(); await press(tab, "Meta+z"); await look();
      await press(tab, "Meta+z"); await look(); await press(tab, "Meta+Shift+z"); await look(); await press(tab, "Meta+Shift+z"); await look(); await tab.keyboard.type("b"); await press(tab, "Meta+z"); await look(); await press(tab, "Meta+z"); await look();
      return seen;
    },
    fixed: [["so ", 0], ["so $x$", 1], ["so ", 0], ["so $x$", 1], ["so ", 0], ["so ", 0], ["so $x$", 1]],
  },
  "MathML without KaTeX, that carries its LaTeX": {
    run: async (tab) => {
      await tab.evaluate(() => { document.querySelector("#line").innerHTML = 'Area <math><semantics><mrow><mi>π</mi><msup><mi>r</mi><mn>2</mn></msup></mrow><annotation encoding="application/x-tex">\\pi r^2</annotation></semantics></math> here'; });
      await copy(tab, "#line"); await paste(tab, "#plain"); return [await value(tab, "#plain"), await drawn(tab)];
    },
    fixed: ["Area $\\pi r^2$ here", 1],
  },
  "a letter built in steps, as on a Czech or a Japanese keyboard, is one step back": {
    // Only Chromium lets a test do this
    only: "chromium",
    run: async (tab) => {
      const cdp = await tab.context().newCDPSession(tab), seen = [];
      const build = async (...steps) => { for (const text of steps) await cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length }); };
      await drop(tab, "#plain", { "text/plain": "$x$" }); await build("に", "にほ", "にほん"); await cdp.send("Input.insertText", { text: "日本" }); seen.push(await value(tab, "#plain"));
      await tab.keyboard.press("ArrowLeft"); await tab.keyboard.press("ArrowRight"); await build("ｋ", "か", ""); seen.push(await value(tab, "#plain"));
      await press(tab, "Meta+z"); seen.push(await value(tab, "#plain")); await press(tab, "Meta+Shift+z"); seen.push(await value(tab, "#plain"));
      return seen;
    },
    fixed: ["$x$日本", "$x$日本", "$x$", "$x$日本"],
  },
  "a selection with formulas has one outline, and none is left after a click": {
    run: async (tab) => {
      await yellow(tab); await drag(tab, "#line"); const line = await outline(tab); await tab.mouse.up(); await press(tab, "Meta+c");
      await tab.mouse.click(500, 880); await tab.waitForTimeout(80); const after = await outline(tab); await paste(tab, "#plain");
      return [line, after, await value(tab, "#plain")];
    },
    fixed: [[1, HIDDEN, true], [0, "rgb(255, 220, 0)"], LINE],
  },
  "half of a formula has the whole one in the outline, because it copies whole": {
    run: async (tab) => {
      await tab.evaluate(() => { const at = document.querySelectorAll(".katex-display .mord.mathnormal"); getSelection().setBaseAndExtent(at[1].firstChild, 0, document.querySelector("#after").firstChild, 8); });
      await tab.waitForTimeout(80); return (await outline(tab))[2] ?? null;
    },
    fixed: true,
  },
  "the outline is there from the first letters of a drag, and none of it lies in a formula that can't be seen": {
    run: async (tab) => {
      await tab.addStyleTag({ content: "#line .katex:first-of-type{display:none}" }); await drag(tab, "#line", "#line", 0.1); const start = (await outline(tab)).slice(0, 2); await tab.mouse.up();
      return [...start, await tab.evaluate(() => document.querySelector("[data-pastemath-outline] path")?.getBoundingClientRect().width > 20)];
    },
    fixed: [1, HIDDEN, true],
  },
  "words without a formula keep the browser's own colour": {
    run: async (tab) => { await yellow(tab); await drag(tab, "#words"); const [shapes, own] = await outline(tab); await tab.mouse.up(); return [shapes, own]; },
    fixed: [0, "rgb(255, 220, 0)"], same: true,
  },
  "the outline is in the text box too, and goes with the formula": {
    run: async (tab) => {
      await copy(tab, "#line"); await paste(tab, "#chat"); await press(tab, "Meta+a"); await tab.waitForTimeout(80); const all = await tab.locator("[data-pastemath=field] [data-pastemath-outline]").count();
      await press(tab, "Backspace"); await tab.waitForTimeout(80); return [all, await tab.locator("[data-pastemath-outline]").count(), await value(tab, "#chat")];
    },
    fixed: [1, 0, ""],
  },
  "the outline ends where a scrolling answer ends, and follows it": {
    run: async (tab) => {
      await tab.addStyleTag({ content: ".katex-display{overflow:auto hidden}#answer{height:90px;overflow:auto}#app{margin-top:0}" });
      const select = (what) => tab.evaluate((what) => { getSelection().removeAllRanges(); if (!what) return; const range = document.createRange(); range.selectNodeContents(document.querySelector(what)); getSelection().addRange(range); }, what);
      const box = await tab.locator("#answer").boundingBox(), seen = [];
      const look = async (y, height) => (await tab.screenshot({ clip: { x: box.x, y, width: box.width - 20, height } })).toString("base64");
      const both = async () => { await tab.waitForTimeout(80); return [await look(box.y, box.height), await look(box.y + box.height, 30)]; };
      for (const what of ["#answer", ".katex-display"]) for (const top of [20, 45]) {
        await select(null); await tab.evaluate((top) => (document.querySelector("#answer").scrollTop = top), top); const before = await both();
        await select(what); await both(); await tab.evaluate((top) => { const answer = document.querySelector("#answer"); answer.scrollTop = 0; answer.scrollTop = top; }, top); const after = await both();
        seen.push([await differ(tab, before[0], after[0]), !(await differ(tab, before[1], after[1])), await tab.locator("[data-pastemath-outline]").count()]);
      }
      return seen;
    },
    fixed: Array(4).fill([true, true, 1]),
  },
  "the outline is never cut off by a card that paints nothing outside itself": {
    run: async (tab) => {
      const seen = [];
      for (const css of ["contain:paint", "content-visibility:auto", "clip-path:inset(0)", "contain:none"]) {
        await tab.evaluate((css) => { document.querySelector("#line").style.cssText = css; getSelection().setBaseAndExtent(document.querySelector("#line").firstChild, 0, document.querySelector("#words").firstChild, 5); }, css);
        await yellow(tab); await tab.waitForTimeout(80);
        // Either the outline lies where nothing cuts it off, or the browser's own colour is there
        seen.push(await tab.evaluate(() => { const card = document.querySelector("[data-pastemath-outline]")?.closest("#line"); return !card || !card.style.cssText || card.style.contain === "none"; }));
      }
      return seen;
    },
    fixed: [true, true, true, true], same: true,
  },
  "the outline stays on its words when the page moves the formula": {
    run: async (tab) => {
      await tab.evaluate(() => { const line = document.querySelector("#line"); line.style.whiteSpace = "nowrap"; line.querySelector(".katex").insertAdjacentHTML("beforebegin", "<i id=gap style='display:inline-block;width:1px'></i>"); getSelection().setBaseAndExtent(line.firstChild, 0, line.lastChild, 3); });
      await tab.waitForTimeout(80); const off = () => tab.evaluate(() => { const range = document.createRange(); range.setStart(document.querySelector("#line").firstChild, 0); range.setEnd(document.querySelector("#line").firstChild, 3); return Math.abs(document.querySelector("[data-pastemath-outline] path").getBoundingClientRect().left - range.getBoundingClientRect().left) < 6; });
      const before = await off(); await tab.evaluate(() => (document.querySelector("#gap").style.width = "90px")); await tab.waitForTimeout(80); return [before, await off()];
    },
    fixed: [true, true],
  },
  "a page that is stretched or turned keeps the browser's own colour, one that is only scaled gets the outline": {
    run: async (tab) => {
      const seen = []; await yellow(tab);
      for (const transform of ["scaleY(2)", "rotate(20deg)", "rotate(90deg)", "scale(0.7)", "translate(9px, 4px)"]) {
        await tab.evaluate((transform) => { document.querySelector("#answer").style.transform = transform; getSelection().removeAllRanges(); }, transform); await tab.waitForTimeout(50);
        await tab.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector("#line")); getSelection().addRange(range); }); await tab.waitForTimeout(80); seen.push((await outline(tab))[1] === HIDDEN);
      }
      return seen;
    },
    fixed: [false, false, false, true, true],
  },
  "text in columns keeps the browser's own colour, because columns cut an outline into pieces": {
    run: async (tab) => {
      await yellow(tab); await tab.evaluate(() => { const columns = document.createElement("div"); columns.style.columns = "2"; columns.id = "columns"; document.querySelector("#line").replaceWith(columns); columns.append(...[1, 2, 3].map(() => Object.assign(document.createElement("p"), { innerHTML: document.querySelector("#matrix").innerHTML + " and words" }))); });
      const pick = async (a, z) => { await tab.evaluate(([a, z]) => { const range = document.createRange(); range.setStart(document.querySelector(a), 0); range.setEnd(document.querySelector(z), 1); getSelection().removeAllRanges(); getSelection().addRange(range); }, [a, z]); await tab.waitForTimeout(80); return tab.evaluate(() => { const svg = document.querySelector("[data-pastemath-outline]"); return [Boolean(svg), Boolean(svg?.closest("#columns"))]; }); };
      return [await pick("#columns p", "#columns p:last-child"), await pick("#columns p", "#matrix")];
    },
    fixed: [[false, false], [true, false]],
  },
  "nothing is left in the page when it is switched off, however often": {
    run: async (tab) => {
      const select = () => tab.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector("#line")); getSelection().removeAllRanges(); getSelection().addRange(range); });
      const clean = await tab.evaluate(() => { window.off?.(); return document.documentElement.outerHTML.length; });
      for (let i = 0; i < 3; i++) { await tab.evaluate(async () => { const { pastemath } = await import("/lib.js"); window.off = pastemath(); }).catch(() => {}); await select(); await tab.waitForTimeout(60); await tab.evaluate(() => window.off?.()); }
      return tab.evaluate((clean) => [document.adoptedStyleSheets.length, document.documentElement.outerHTML.length - clean], clean);
    },
    fixed: [0, 0],
  },
  "the page doesn't get longer when its last line is selected": {
    run: async (tab) => {
      await tab.evaluate(() => { document.body.style.margin = "0"; document.querySelector("#answer").append(document.querySelector("#line")); document.querySelector("#app").remove(); document.querySelectorAll("p > textarea, #rich").forEach((e) => e.remove()); document.querySelectorAll("p:empty").forEach((e) => e.remove()); document.querySelector("#line").style.margin = "0"; document.querySelector("#answer").style.paddingTop = "2000px"; });
      const size = () => tab.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]); const before = await size();
      await tab.evaluate(() => { scrollTo(0, 9999); const range = document.createRange(); range.selectNodeContents(document.querySelector("#line")); getSelection().removeAllRanges(); getSelection().addRange(range); }); await tab.waitForTimeout(80); return JSON.stringify(await size()) === JSON.stringify(before);
    },
    fixed: true, same: true,
  },
  "outline: false leaves the selection to the browser": {
    run: async (tab) => { await yellow(tab); await drag(tab, "#line"); const [shapes, own] = await outline(tab); await tab.mouse.up(); return [shapes, own]; },
    fixed: [0, "rgb(255, 220, 0)"], same: true, options: "{ outline: false }",
  },
  "a part of the page that is switched off copies as it did": {
    run: async (tab) => { await tab.evaluate(() => (document.querySelector("#answer").dataset.pastemath = "off")); await copy(tab, "#line"); await tab.waitForTimeout(80); const [shapes] = await outline(tab); await paste(tab, "#rich"); return [shapes, (await value(tab, "#rich")).includes("$")]; },
    fixed: [0, false], same: true,
  },
  "LaTeX in a code block puts no backslash on a price": {
    run: async (tab) => { await tab.evaluate(() => { document.querySelector("#after").textContent = "From $5 to $10."; document.querySelector("pre").textContent = "$$y^2$$"; }); await copy(tab, ".katex-display", "pre"); await paste(tab, "#plain"); return (await value(tab, "#plain")).split("\n").filter(Boolean).slice(1); },
    fixed: ["From $5 to $10.", "$$y^2$$"],
  },
  "two formulas deleted in a row come back one by one": {
    run: async (tab) => {
      const seen = [], look = async () => seen.push(await value(tab, "#plain"));
      await copy(tab, "#line"); await tab.click("#plain"); await drop(tab, "#plain", { "text/plain": "$ax^2+bx+c=0$$x$" }); await press(tab, "Backspace", "Backspace"); await look(); await press(tab, "Meta+z"); await look(); await press(tab, "Meta+z"); await look();
      return seen;
    },
    fixed: ["", "$ax^2+bx+c=0$", "$ax^2+bx+c=0$$x$"],
  },
  "a long paste scrolls to the caret, as in a normal textarea": {
    same: true,
    run: async (tab) => {
      const end = () => tab.evaluate(() => { const box = document.querySelector("[data-pastemath=field]") ?? document.querySelector("#fixed"); return box.scrollTop > 50 && box.scrollHeight - box.clientHeight - box.scrollTop < 16; });
      await tab.click("#fixed"); await tab.keyboard.insertText("word\n".repeat(20)); await copy(tab, "#line"); await tab.evaluate(() => { const box = document.querySelector("#fixed"); box.scrollTop = 0; box.focus(); box.setSelectionRange(box.value.length, box.value.length); }); await press(tab, "Meta+v"); return end();
    },
    fixed: true,
  },
  "a formula wider than the box gets smaller until it fits, also when the box does": {
    options: "{ render: (tex, element) => { const wide = element.appendChild(document.createElement('b')); wide.textContent = 'm'; wide.style.cssText = 'display:inline-block;width:45em'; } }",
    run: async (tab) => {
      const seen = [], look = async () => seen.push(await tab.evaluate(() => { const box = document.querySelector("[data-pastemath=field] [data-pastemath]"); return !!box && box.scrollWidth <= box.clientWidth + 1 && parseFloat(getComputedStyle(box).fontSize) < 16; }));
      await tab.click("#plain"); await drop(tab, "#plain", { "text/plain": "$$w$$" }); await look(); await tab.evaluate(() => (document.querySelector("#plain").style.width = "500px")); await tab.waitForTimeout(100); await look(); return seen;
    },
    fixed: [true, true],
  },
  "a formula in a sentence that is far too wide scrolls, until there is room for it": {
    options: "{ render: (tex, element) => { const wide = element.appendChild(document.createElement('b')); wide.textContent = 'm'; wide.style.cssText = 'display:inline-block;width:100em'; } }",
    run: async (tab) => {
      const look = () => tab.evaluate(() => { const layer = document.querySelector("[data-pastemath=field]"), box = layer?.querySelector("[data-pastemath]"); if (!box) return null; box.scrollLeft = 9999; return [box.scrollLeft > 50, box.getBoundingClientRect().right <= layer.getBoundingClientRect().right]; });
      await tab.click("#plain"); await drop(tab, "#plain", { "text/plain": "so $w$ is" }); const narrow = await look();
      await tab.evaluate(() => (document.querySelector("#plain").style.width = "2000px")); await tab.waitForTimeout(100); return [narrow, await look(), await value(tab, "#plain")];
    },
    fixed: [[true, true], [false, true], "so $w$ is"],
  },
  "a selection reads as LaTeX, for a quote, and words alone as they are": {
    run: async (tab) => {
      const read = (from, to) => tab.evaluate(([from, to]) => { const range = document.createRange(); range.setStartBefore(document.querySelector(from)); range.setEndAfter(document.querySelector(to)); getSelection().removeAllRanges(); getSelection().addRange(range); return window.math ? math.selectedText() : getSelection().toString(); }, [from, to]);
      const all = [await read("#line .katex", "#line .katex"), await read(".katex-display", "#after"), await read("#words", "#words")];
      return [...all, await tab.evaluate(() => { getSelection().removeAllRanges(); return window.math ? math.selectedText() : ""; })];
    },
    fixed: ["$ax^2+bx+c=0$", `$$${QUADRATIC}$$\n\nIt costs $5 to try.`, "Only words.", ""],
  },
  "a quote and a sent message are drawn, and copy as LaTeX again": {
    run: async (tab) => {
      const seen = await tab.evaluate((text) => {
        const box = document.body.appendChild(document.createElement("div")); box.id = "message"; box.textContent = "old";
        if (window.math) math.drawMath(text, box); else box.textContent = text;
        const plain = box.cloneNode(true); plain.querySelectorAll(".katex").forEach((k) => k.replaceWith("#"));
        return [plain.textContent, box.querySelectorAll(".katex").length, box.querySelectorAll(".katex-display").length, box.querySelectorAll("img").length];
      }, `Why \\(ax^2+bx+c=0\\) for $x$, \\$5 and $6, $nobody$ <img src=x>? $$${QUADRATIC}$$`);
      await copy(tab, "#message"); await paste(tab, "#plain"); return [...seen, await value(tab, "#plain")];
    },
    fixed: ["Why # for #, $5 and $6, $nobody$ <img src=x>? #", 3, 1, 0, `Why $ax^2+bx+c=0$ for $x$, $5 and $6, \\$nobody\\$ <img src=x>?\n$$${QUADRATIC}$$`],
  },
  "a message that nothing on the page can draw, with `render`": {
    run: (tab) => tab.evaluate(() => { const box = document.createElement("div"); if (!window.math) return ""; const render = (tex, element) => { if (tex === "bad") throw new Error("bad"); element.append(`[${tex}]`); }; math.drawMath("so $y^2$ or $bad$ and $y^2$", box, render); return box.textContent; }),
    fixed: "so [y^2] or $bad$ and [y^2]",
  },
  "what ChatGPT copies, signed in, is drawn with `render`": {
    options: "{ render: (tex, element) => (element.textContent = `[${tex}]`) }",
    run: async (tab) => {
      const tex = "c=\\sqrt{a^2+b^2}";
      await tab.click("#plain"); await drop(tab, "#plain", { "text/plain": `so \\(${tex}\\).`, "text/html": `<span>so </span><span><span data-math-source="${tex}" data-math-display="false">\\(${tex}\\)</span></span><span>.</span>` });
      return [await value(tab, "#plain"), await tab.evaluate(() => document.querySelector("[data-pastemath=field]")?.textContent)];
    },
    fixed: ["so \\(c=\\sqrt{a^2+b^2}\\).", "so [c=\\sqrt{a^2+b^2}]."],
  },
  "undo doesn't bring back what was sent": {
    run: async (tab) => { await copy(tab, "#line"); await paste(tab, "#chat"); await press(tab, "Enter", "Meta+z"); return [await value(tab, "#chat"), JSON.parse(await tab.locator("#sent").innerText()).length]; },
    fixed: ["", 1],
  },
  "four hundred formulas": {
    run: async (tab) => {
      await tab.evaluate(() => { const line = document.querySelector("#line"); for (let i = 0; i < 199; i++) line.after(line.cloneNode(true)); });
      await copy(tab, "#line", ".katex-display"); await paste(tab, "#plain"); const start = Date.now(); await tab.keyboard.type("a"); const [all, ms] = [await drawn(tab), Date.now() - start];
      return [all, ms < 1500];
    },
    fixed: [401, true],
  },
};

const lib = readFileSync(new URL("../lib/pastemath.js", import.meta.url), "utf8");
const start = (options) => `<script type="module">import * as math from "/lib.js"; window.math = math; window.off = math.pastemath(${options});</script>`;
const only = process.argv[2] ?? "";

const test = async (name) => {
  const browser = await playwright[name].launch().catch(() => null);
  if (!browser) return [`${name}: not on this Mac, NOT TESTED`];
  const lines = [`${name} ${browser.version()}`];
  for (const [what, { run, fixed, same, options = "", only: engine = name }] of Object.entries(cases)) {
    if (!what.includes(only) || engine !== name) continue;
    const got = [];
    for (const on of [false, true]) {
      const tab = await browser.newPage({ viewport: { width: 800, height: 900 } });
      tab.setDefaultTimeout(8000);
      tab.on("pageerror", (e) => { lines.push(`  ERROR in the page: ${e.message}`); process.exitCode = 1; });
      // Modules don't load from a file, so Playwright itself answers for a made-up address. Nothing leaves this Mac.
      await tab.route("http://pastemath.test/**", (r) => r.fulfill(r.request().url().endsWith("/lib.js") ? { contentType: "text/javascript", body: lib } : { contentType: "text/html; charset=utf-8", body: PAGE + (on ? start(options) : "") }));
      await tab.goto("http://pastemath.test/"); if (on) await tab.waitForFunction("window.off");
      got.push(await run(tab).catch((e) => `stopped: ${e.message.split("\n")[0]}`)); await tab.close();
    }
    const [without, withIt] = got.map((v) => JSON.stringify(v));
    // Where nothing was broken, pastemath may not change anything either
    const good = withIt === JSON.stringify(fixed) && (!same || without === withIt); if (!good) process.exitCode = 1;
    const short = (text) => (text.length > 150 ? `${text.slice(0, 150)}…` : text);
    lines.push(`  ${good ? "ok  " : "FAIL"} ${what}: without ${short(without)}, with ${good ? short(withIt) : `${withIt}, should be ${JSON.stringify(fixed)}`}`);
  }
  await browser.close();
  return lines;
};
const all = await Promise.all(["chromium", "webkit", "firefox"].map(test));
for (const lines of all) console.log(lines.join("\n"));
if (all.every((lines) => lines[0].endsWith("NOT TESTED"))) throw new Error("No browser started, so nothing was tested. Run: npx playwright install chromium webkit");
