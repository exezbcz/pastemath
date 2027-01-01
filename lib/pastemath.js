// src/formula.ts
var FORMULA = ".katex-display, .katex, mjx-container, math";
var LATEX = /\$\$([^]+?)\$\$|\\\[((?:\\[^[\]]|[^\\])+?)\\\]|\\\(((?:\\[^()]|[^\\])+?)\\\)|(?<!\\)\$(?![\s$])((?:\\[^]|[^\\$\n])*?[^\s\\$]|(?:\\[^]|[^\\$\n])*?\\[^\s])\$(?!\d)/gu;
function split(text) {
  const parts = [];
  let from = 0;
  for (const found of text.matchAll(LATEX)) {
    const tex = (found[1] ?? found[2] ?? found[3] ?? found[4]).trim();
    if (!tex) continue;
    if (found.index > from) parts.push(text.slice(from, found.index));
    from = found.index + found[0].length;
    const sure = found[4] === void 0 || !/^(?!(?:th|st|nd|rd|s)\b)[\p{L}_{]/u.test(text.slice(from, from + 4));
    parts.push({ source: found[0], tex, display: (found[1] ?? found[2]) !== void 0, sure });
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}
function formulaAround(node) {
  const at = node instanceof Element ? node : node.parentElement;
  let formula = at?.closest(FORMULA) ?? null;
  for (let outer = formula; outer; outer = outer.parentElement?.closest(FORMULA) ?? null) formula = outer;
  return formula;
}
var visiblePart = (formula) => formula.querySelector(".katex-html") ?? formula;
var texOf = (formula) => {
  const tex = formula.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
  return tex?.replace(/(?<!\\)((?:\\\\)*)\\$/u, "$1").trim() || void 0;
};
function pack(piece, formula) {
  const math = (formula.matches("math") ? formula : formula.querySelector("math"))?.cloneNode(true);
  math?.querySelector("annotation")?.remove();
  if (math) piece.dataset.pastemath = math.outerHTML;
}
var isDisplay = (formula) => formula.matches('.katex-display, [display="true"], [display="block"]') || formula.querySelector('math[display="block"]') !== null;
function clip(range, node) {
  const inside = node.ownerDocument.createRange();
  inside.selectNodeContents(node);
  if (range.compareBoundaryPoints(Range.START_TO_START, inside) > 0) inside.setStart(range.startContainer, range.startOffset);
  if (range.compareBoundaryPoints(Range.END_TO_END, inside) < 0) inside.setEnd(range.endContainer, range.endOffset);
  return inside;
}
var holds = (range, formula) => range.intersectsNode(formula) && /[^\s\u200b]/u.test(clip(range, visiblePart(formula)).toString());
var TAGS = new Set("math mrow mi mn mo ms mtext mspace msup msub msubsup mfrac msqrt mroot mover munder munderover mmultiscripts mprescripts none mtable mtr mtd mpadded mphantom menclose mstyle merror".split(" "));
var ATTRIBUTES = new Set("display mathvariant stretchy fence separator symmetric largeop movablelimits form lspace rspace minsize maxsize accent accentunder displaystyle scriptlevel width height depth voffset linethickness columnalign columnspacing rowspacing rowalign columnlines rowlines notation mathsize mathcolor".split(" "));
function cleanMath(markup, doc) {
  const build = (from) => {
    const tag = from.localName;
    if (tag === "semantics") return from.firstElementChild && build(from.firstElementChild);
    if (!TAGS.has(tag)) return null;
    const to = doc.createElementNS("http://www.w3.org/1998/Math/MathML", tag);
    for (const { name, value } of from.attributes) if (ATTRIBUTES.has(name)) to.setAttribute(name, value);
    for (const child of from.childNodes) {
      const made = child instanceof Text || child.nodeType === 3 ? doc.createTextNode(child.nodeValue) : child.nodeType === 1 ? build(child) : null;
      if (made) to.append(made);
    }
    return to;
  };
  const math = new DOMParser().parseFromString(markup, "text/html").querySelector("math");
  return math && build(math);
}

// src/copy.ts
var SKIPPED = "script, style, template, textarea, select, svg";
var DOLLAR = "\uFDD0";
var isSelectable = (style) => style.display !== "none" && style.visibility !== "hidden" && (style.userSelect || style.getPropertyValue("-webkit-user-select")) !== "none";
var isRead = (node, style) => node.localName === "button" ? node.querySelector(FORMULA) !== null : isSelectable(style);
function takenBy(range) {
  const common = range.commonAncestorContainer;
  const meant = formulaAround(common) ?? (/[^\s\u200b]/u.test(range.toString()) ? null : formulaAround(range.startContainer));
  return {
    top: formulaAround(common)?.parentElement ?? (common instanceof Element ? common : common.parentElement),
    takes: (formula) => formula === meant || holds(range, formula)
  };
}
function misread(text) {
  const pieces = text.split(DOLLAR);
  const escaped = /* @__PURE__ */ new Set();
  for (; ; ) {
    const before = escaped.size;
    const places = [];
    let plain = pieces[0];
    for (const [i2, piece] of pieces.slice(1).entries()) {
      if (escaped.has(i2)) plain += "\\";
      places.push(plain.length);
      plain += "$" + piece;
    }
    let from = 0, i = 0;
    for (const part of split(plain)) {
      const to = from + (typeof part === "string" ? part : part.source).length;
      for (; i < places.length && places[i] < to; i++) if (typeof part !== "string") escaped.add(i);
      from = to;
    }
    if (escaped.size === before) return escaped;
  }
}
function readRange(range) {
  const { top, takes } = takenBy(range);
  if (!top || ![...top.querySelectorAll(FORMULA)].some((f) => texOf(f) && takes(f))) return null;
  const inert = top.ownerDocument.implementation.createHTMLDocument("");
  let text = "";
  let breaks = 0;
  const breakLine = (n) => breaks = Math.max(breaks, n);
  const write = (more) => {
    if (breaks && text) text = text.replace(/ +$|\n$/u, "") + "\n".repeat(breaks);
    breaks = 0;
    text += more;
  };
  const visitText = (node, into, parent, code) => {
    const part = clip(range, node).toString();
    if (!part || part === "\u200B") return;
    const shown = code ? part : part.replaceAll("$", DOLLAR);
    into.appendChild(inert.createTextNode(shown));
    if (/^table(?!-c)/u.test(parent.display)) return;
    if (/^(?:pre|break-spaces)/u.test(parent.whiteSpace)) return write(shown);
    const flowing = shown.replace(/[ \t\r\n\f]+/gu, " ");
    const visible = !text || breaks || /[ \t\n]$/u.test(text) ? flowing.replace(/^ /u, "") : flowing;
    if (visible) write(visible);
  };
  const visitFormula = (formula, into) => {
    if (!takes(formula)) return;
    const tex = texOf(formula);
    const display = isDisplay(formula);
    const mark = display ? "$$" : "$";
    const shown = tex ? mark + tex + mark : (visiblePart(formula).textContent ?? "").replace(/[\s\u200b]+/gu, "");
    if (display) breakLine(1);
    write(shown);
    if (display) breakLine(1);
    const piece = into.appendChild(inert.createElement(display ? "div" : "span"));
    piece.textContent = shown;
    if (tex) pack(piece, formula);
  };
  let cell = null;
  const visit = (node, into, parent, code) => {
    if (!range.intersectsNode(node)) return;
    if (node instanceof Text) return visitText(node, into, parent, code);
    if (!(node instanceof Element) || node.matches(SKIPPED)) return;
    const style2 = getComputedStyle(node);
    if (!isRead(node, style2)) return;
    if (node.matches(FORMULA)) return visitFormula(node, into);
    const copy = into.appendChild(node.localName === "button" ? inert.createElement("span") : inert.importNode(node, false));
    if (node.localName === "br") return write("\n");
    const { display } = style2;
    const lines = node.localName === "p" ? 2 : /^(?:inline|contents|table-(?!row$|caption))/u.test(display) ? 0 : 1;
    if (lines) breakLine(lines);
    if (display === "table-cell") {
      if (cell && cell.parentElement === node.parentElement) write("	");
      cell = node;
    }
    for (const child of node.childNodes) visit(child, copy, style2, code || /^(?:pre|code)$/u.test(node.localName));
    if (lines) breakLine(lines);
  };
  const out = inert.createElement("div");
  const style = getComputedStyle(top);
  for (const child of top.childNodes) visit(child, out, style, top.closest("pre, code") !== null);
  const escaped = misread(text);
  let nth = 0;
  const finish = (part) => (nth = 0, part.replaceAll(DOLLAR, () => escaped.has(nth++) ? "\\$" : "$"));
  return { text: finish(text), html: finish(out.innerHTML) };
}

// src/field.ts
var SHARED = "font-family font-size font-style font-weight font-stretch font-variant font-feature-settings font-variation-settings font-kerning line-height letter-spacing word-spacing text-align text-indent text-transform tab-size direction color caret-color cursor padding-top padding-right padding-bottom padding-left border-top-width border-right-width border-bottom-width border-left-width scroll-padding scrollbar-width scrollbar-color".split(" ");
function keysOf(event) {
  const name = event.key.toLowerCase();
  if (!(event.metaKey || event.ctrlKey) || event.altKey || name !== "z" && !(name === "y" && event.ctrlKey)) return 0;
  return name === "z" && !event.shiftKey ? -1 : 1;
}
var SCROLLS = { display: "inline-block", "max-width": "100%", overflow: "auto hidden", "vertical-align": "middle" };
var GAP = "\u200B";
var SMALLEST = 0.5;
var Field = class {
  constructor(area, draw, learn, closed, past) {
    this.area = area;
    this.draw = draw;
    this.learn = learn;
    this.closed = closed;
    const view = area.ownerDocument.defaultView;
    const style = view.getComputedStyle(area);
    this.last = area.value;
    this.history = past?.history ?? [{ value: area.value, from: area.selectionStart, to: area.selectionEnd }];
    this.at = past?.at ?? 0;
    const row = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    this.grows = style.getPropertyValue("field-sizing") === "content" || area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) < row * 1.8;
    this.ring = ["outline", "outline-offset", "box-shadow", "border-color"].map((name) => [name, style.getPropertyValue(name)]);
    this.tabIndex = area.getAttribute("tabindex");
    this.end = area.ownerDocument.createElement("br");
    const layer = this.layer = area.ownerDocument.createElement("div");
    layer.dataset.pastemath = "field";
    layer.contentEditable = "plaintext-only";
    layer.setAttribute("role", "textbox");
    layer.setAttribute("aria-multiline", "true");
    layer.setAttribute("aria-label", area.getAttribute("aria-label") ?? area.labels[0]?.textContent?.trim() ?? area.placeholder);
    layer.spellcheck = area.spellcheck;
    layer.style.cssText = "position:absolute;box-sizing:border-box;margin:0;border:0 solid transparent;outline:0;background:none;white-space:pre-wrap;overflow-wrap:break-word;overflow:hidden auto;user-select:text;-webkit-user-select:text;";
    const { x, y, width } = area.getBoundingClientRect();
    const moved = () => {
      const now = area.getBoundingClientRect();
      return now.x !== x || now.y !== y || now.width !== width;
    };
    const z = parseInt(style.zIndex);
    if (z) layer.style.zIndex = String(z);
    area.after(layer);
    if (moved()) {
      area.before(layer);
      layer.style.zIndex = String((z || 0) + 1);
    }
    const proto = Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype, "value");
    this.own = Object.getOwnPropertyDescriptor(area, "value");
    this.inner = proto;
    const base = this.own ?? proto;
    Object.defineProperty(area, "value", {
      configurable: true,
      enumerable: base.enumerable,
      get: () => base.get.call(area),
      set: (value) => {
        base.set.call(area, value);
        this.follow();
      }
    });
    const caret = (which) => ({ configurable: true, get: () => this.state()[which], set: (at) => this.select(...which === "from" ? [at, Math.max(at, this.state().to)] : [Math.min(at, this.state().from), at]) });
    Object.defineProperties(area, { selectionStart: caret("from"), selectionEnd: caret("to"), setSelectionRange: { configurable: true, value: (from, to) => this.select(Math.min(from, to), to) }, setRangeText: { configurable: true, value: (...change) => this.setRange(...change) } });
    for (const name of ["-webkit-text-fill-color", "min-height", "max-height", "overflow", "outline", "outline-offset", "box-shadow", "border-color"]) this.before.push([name, area.style.getPropertyValue(name), area.style.getPropertyPriority(name)]);
    area.style.setProperty("-webkit-text-fill-color", "transparent", "important");
    area.tabIndex = -1;
    const { signal } = this.abort;
    layer.addEventListener("input", (e) => {
      if (e.inputType.startsWith("delete")) {
        for (const br of layer.querySelectorAll("br")) if (br !== this.end && !this.breaks.has(br)) br.remove();
      }
      this.typed(e.isComposing);
    }, { signal });
    layer.addEventListener("compositionend", () => this.typed(false), { signal });
    layer.addEventListener("beforeinput", (e) => this.beforeInput(e), { signal });
    layer.addEventListener("paste", (e) => this.paste(e), { signal });
    layer.addEventListener("copy", (e) => this.copy(e), { signal });
    layer.addEventListener("cut", (e) => this.copy(e), { signal });
    area.ownerDocument.addEventListener("selectionchange", () => this.keepCaret(this.focused), { signal });
    for (const type of ["keydown", "keypress", "keyup"]) layer.addEventListener(type, (e) => this.key(e), { signal });
    for (const type of ["focus", "focusin", "blur", "focusout"]) view.addEventListener(type, (e) => this.focusMoved(e), { capture: true, signal });
    view.addEventListener("click", (e) => this.settle(e), { capture: true, signal });
    view.addEventListener("scroll", (e) => e.target !== layer && this.place(), { capture: true, passive: true, signal });
    area.form?.addEventListener("reset", () => queueMicrotask(() => this.follow()), { signal });
    this.resized = new view.ResizeObserver(() => area.isConnected ? this.place() : this.close());
    for (const box of [area, area.parentElement, area.offsetParent]) if (box) this.resized.observe(box);
    this.changed = new view.MutationObserver(() => layer.contentEditable = this.locked ? "false" : "plaintext-only");
    for (let box = area; box; box = box.parentElement?.closest("fieldset")) this.changed.observe(box, { attributes: true, attributeFilter: ["disabled", "readonly"] });
    this.show(this.history[this.at]);
    if (area.ownerDocument.activeElement === area) this.focus();
  }
  area;
  draw;
  learn;
  closed;
  layer;
  abort = new AbortController();
  resized;
  changed;
  own;
  inner;
  before = [];
  ring;
  tabIndex;
  history;
  at;
  building = false;
  edited = { when: 0, by: 0 };
  open = true;
  writing = false;
  /** Whether the textarea grows with its text. One with a fixed height scrolls instead, and so does the layer. */
  grows;
  last;
  gaps = /* @__PURE__ */ new WeakSet();
  breaks = /* @__PURE__ */ new WeakSet();
  /** Closes the layer. The last line needs something in it to be a line. */
  end;
  left = "";
  /** Formulas in a sentence that scroll, because they are too wide even at their smallest. */
  scrolling = /* @__PURE__ */ new WeakSet();
  /** The width that the formulas were made to fit. */
  fitted = 0;
  /** Puts text where the selection is, as a paste does. */
  insert(text) {
    const { value, from, to } = this.state();
    const { maxLength } = this.area;
    const fits = maxLength < 0 ? text : text.slice(0, Math.max(0, maxLength - value.length + to - from));
    if (fits || from !== to) this.apply({ value: value.slice(0, from) + fits + value.slice(to), from: from + fits.length, to: from + fits.length });
  }
  /** What a textarea's own setRangeText does. */
  setRange(text, start, end, mode = "preserve") {
    const { area } = this;
    const { value, from, to } = this.state();
    const [first, last] = [Math.min(start ?? from, value.length), Math.min(end ?? to, value.length)];
    const stop = first + text.length;
    const keep = (at, inside) => at > last ? at + stop - last : at > first ? inside : at;
    area.value = value.slice(0, first) + text + value.slice(last);
    if (mode === "preserve") area.setSelectionRange(keep(from, first), keep(to, stop));
    else area.setSelectionRange(mode === "end" ? stop : first, mode === "start" ? first : stop);
  }
  /** Takes away what is selected, or the formula or line break beside the caret. In the middle of text, that is left to the browser. */
  erase(side) {
    const { value, from, to } = this.state();
    const end = from === to ? from + side * this.beside(from, side) : to;
    if (end === from) return false;
    const start = Math.min(from, end);
    this.apply({ value: value.slice(0, start) + value.slice(Math.max(from, end)), from: start, to: start }, from === to && Math.abs(end - from) < 3);
    return true;
  }
  /** With `past`, an undo can bring the last formula back. */
  close(past) {
    if (!this.open) return;
    this.open = false;
    const { area, layer } = this;
    const active = this.focused;
    const { from, to } = active ? this.state() : this.history[this.at];
    if (this.own) Object.defineProperty(area, "value", this.own);
    else delete area.value;
    for (const name of ["selectionStart", "selectionEnd", "setSelectionRange", "setRangeText"]) delete area[name];
    for (const [name, value, priority] of this.before) area.style.setProperty(name, value, priority);
    if (!area.getAttribute("style")) area.removeAttribute("style");
    if (this.tabIndex === null) area.removeAttribute("tabindex");
    else area.setAttribute("tabindex", this.tabIndex);
    if (active && area.isConnected) {
      area.focus({ preventScroll: true });
      area.setSelectionRange(from, to);
    }
    this.abort.abort();
    this.resized.disconnect();
    this.changed.disconnect();
    layer.remove();
    this.closed(past);
  }
  /** Shows a new text, tells the page about it and remembers it for an undo. */
  apply(state, typing = false) {
    if (this.locked) return;
    this.remember(state, typing);
    this.show(state);
    this.tell(state.value);
    this.reveal();
  }
  /** Scrolls to the caret, as a textarea does after a paste or an undo. */
  reveal() {
    const { layer } = this;
    if (!this.open || !this.focused) return;
    const { to } = this.history[this.at];
    if (to === this.last.length) return void (layer.scrollTop = layer.scrollHeight);
    const [node, offset] = this.point(to);
    const range = layer.ownerDocument.createRange();
    if (node instanceof Text) {
      range.setStart(node, Math.max(0, offset - 1));
      range.setEnd(node, Math.min(node.length, Math.max(offset, 1)));
    } else range.selectNode(node.childNodes[offset]);
    const [box, caret] = [layer.getBoundingClientRect(), range.getBoundingClientRect()];
    if (!caret.height) return;
    const scale = box.height / layer.offsetHeight || 1;
    if (caret.top < box.top) layer.scrollTop -= (box.top - caret.top) / scale;
    else if (caret.bottom > box.bottom) layer.scrollTop += (caret.bottom - box.bottom) / scale;
  }
  /** Makes formulas that are wider than the box smaller. */
  fit() {
    const { layer } = this;
    const style = layer.ownerDocument.defaultView.getComputedStyle(layer);
    const room = layer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const scale = layer.getBoundingClientRect().width / layer.offsetWidth || 1;
    const formulas = [...layer.querySelectorAll(":scope > [data-pastemath]")];
    for (const formula of formulas) {
      formula.style.removeProperty("font-size");
      if (this.scrolling.delete(formula)) for (const name of Object.keys(SCROLLS)) formula.style.removeProperty(name);
    }
    const widths = formulas.map((f) => f.style.display ? f.scrollWidth : Math.max(0, ...[...f.getClientRects()].map((r) => r.width / scale)));
    for (const [i, formula] of formulas.entries()) {
      const size = Math.floor(room / widths[i] * 100) / 100;
      if (widths[i] <= room + 1) continue;
      formula.style.setProperty("font-size", `${Math.max(SMALLEST, size)}em`);
      if (size >= SMALLEST || formula.style.display) continue;
      this.scrolling.add(formula);
      for (const [name, value] of Object.entries(SCROLLS)) formula.style.setProperty(name, value);
    }
  }
  get locked() {
    return this.area.matches(":disabled") || this.area.readOnly;
  }
  remember(state, typing) {
    const [last, now] = [this.last.length, state.value.length];
    const together = this.building || typing && Math.sign(now - last) === this.edited.by && Date.now() - this.edited.when < 800;
    this.history.length = this.at + 1;
    if (together) this.history[this.at] = state;
    else this.at = this.history.push(state) - 1;
    this.edited = { when: typing ? Date.now() : 0, by: Math.sign(now - last) };
  }
  /** Gives the textarea the text, in the way that React and others notice. */
  tell(value) {
    const { area } = this;
    this.last = value;
    const height = area.offsetHeight;
    this.writing = true;
    this.inner.set.call(area, value);
    this.writing = false;
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    if (!this.open) return;
    if (!this.layer.querySelector("[data-pastemath]")) return this.close({ history: this.history, at: this.at });
    this.size(height);
  }
  /** The page changed the text. */
  follow() {
    const { value } = this.area;
    if (this.writing || !this.open || value === this.last) return;
    const { from, to } = this.state();
    const state = { value, from: Math.min(from, value.length), to: Math.min(to, value.length) };
    this.remember(state, false);
    this.last = value;
    this.show(state);
    if (this.layer.querySelector("[data-pastemath]")) this.size();
    else this.close();
  }
  /** Draws the text with its formulas. */
  show({ value, from, to }) {
    const doc = this.area.ownerDocument;
    const lines = (text) => text.split("\n").flatMap((line, i) => {
      const br = doc.createElement("br");
      this.breaks.add(br);
      return [...i ? [br] : [], ...line ? [doc.createTextNode(line)] : []];
    });
    const nodes = split(value).flatMap((part) => {
      const math = typeof part === "string" ? null : this.draw(part);
      if (!math || typeof part === "string") return lines(typeof part === "string" ? part : part.source);
      const box = doc.createElement("span");
      box.dataset.pastemath = part.source;
      box.contentEditable = "false";
      box.style.cssText = `text-indent:0;white-space:normal;${part.display ? "display:inline-block;max-width:100%;overflow:auto hidden;vertical-align:middle;padding:.35em 0" : ""}`;
      box.append(math);
      return box;
    });
    const { scrollTop } = this.layer;
    this.layer.replaceChildren(...nodes, this.end);
    this.layer.normalize();
    for (const formula of this.formulas) for (const side of ["before", "after"]) {
      if ((side === "before" ? formula.previousSibling : formula.nextSibling) instanceof Text) continue;
      const gap = doc.createTextNode(GAP);
      this.gaps.add(gap);
      formula[side](gap);
    }
    if (this.fitted) this.fit();
    this.layer.scrollTop = scrollTop;
    this.select(from, to);
  }
  /** The text of one child of the layer. The line break at the end is not part of it. */
  textOf(node) {
    if (node instanceof HTMLElement && node.dataset.pastemath) return node.dataset.pastemath;
    if (node.nodeName === "BR") return node === this.end ? "" : "\n";
    return this.gaps.has(node) ? node.textContent.replace(GAP, "") : node.textContent;
  }
  get formulas() {
    return [...this.layer.querySelectorAll(":scope > [data-pastemath]")];
  }
  read() {
    return [...this.layer.childNodes].map((node) => this.textOf(node)).join("");
  }
  /** How many characters of the text come before a point in the layer. A formula is taken whole, so a point in it is after it, or with `start` before it. */
  offset(node, offset, start = false) {
    const { layer } = this;
    if (node === layer) return [...layer.childNodes].slice(0, offset).reduce((sum, child2) => sum + this.textOf(child2).length, 0);
    let child = node;
    while (child.parentNode !== layer) {
      if (!child.parentNode) return this.last.length;
      child = child.parentNode;
    }
    const from = this.offset(layer, [...layer.childNodes].indexOf(child));
    if (child !== node || !(node instanceof Text)) return from + (start ? 0 : this.textOf(child).length);
    const before = node.data.slice(0, offset);
    return from + (this.gaps.has(node) ? before.replace(GAP, "") : before).length;
  }
  state(focused = this.focused) {
    const now = this.area.ownerDocument.getSelection();
    const value = this.read();
    if (!focused || !now?.rangeCount || !this.layer.contains(now.anchorNode) || !this.layer.contains(now.focusNode)) return { ...this.history[this.at], value };
    const range = now.getRangeAt(0);
    return { value, from: this.offset(range.startContainer, range.startOffset, !range.collapsed), to: this.offset(range.endContainer, range.endOffset) };
  }
  point(offset) {
    const children = [...this.layer.childNodes];
    for (const [i, child] of children.entries()) {
      const { length } = this.textOf(child);
      if (child instanceof Text && offset <= length) return [child, offset + child.data.length - length];
      if (offset <= 0) return [this.layer, i];
      offset -= length;
    }
    return [this.layer, children.length - 1];
  }
  /** Like in a textarea, this doesn't take the focus. The caret is there when the focus comes. */
  select(from, to) {
    Object.assign(this.history[this.at], { from: Math.min(from, to), to: Math.max(from, to) });
    if (this.focused) this.area.ownerDocument.getSelection().setBaseAndExtent(...this.point(from), ...this.point(to));
  }
  /** After a click in a formula, the caret goes to the side that is nearer. After a double click, the formula is selected. */
  settle(event) {
    const now = this.area.ownerDocument.getSelection();
    const hit = this.formulas.find((f) => f.contains(now?.anchorNode ?? null) || f.contains(now?.focusNode ?? null));
    if (!hit) return;
    const { from, to } = this.state(true);
    const { left, width } = hit.getBoundingClientRect();
    const at = now.isCollapsed && event.clientX < left + width / 2 ? to - this.textOf(hit).length : to;
    this.select(now.isCollapsed ? at : from, at);
    if (!this.focused) this.focus();
  }
  get focused() {
    return this.layer.contains(this.area.ownerDocument.activeElement);
  }
  focus() {
    const { from, to } = this.history[this.at];
    this.layer.focus({ preventScroll: true });
    this.select(from, to);
  }
  /** How long the formula, the line break or the lonely letter right beside a place in the text is. Zero when there is more text. */
  beside(offset, side) {
    let start = 0;
    for (const child of this.layer.childNodes) {
      const text = this.textOf(child);
      const { length } = text;
      if (length && (!(child instanceof Text) || [...text].length === 1) && (side < 0 ? start + length : start) === offset) return length;
      start += length;
    }
    return 0;
  }
  /** Someone typed, and the browser has already put it into the layer. */
  typed(composing) {
    const { area, layer } = this;
    const state = this.state();
    const over = area.maxLength >= 0 && state.value.length > area.maxLength && state.value.length > this.last.length;
    if (over) return composing ? void 0 : this.show(this.history[this.at]);
    const news = state.value !== this.last;
    if (news) this.remember(state, true);
    if (this.building && !composing && this.history[this.at - 1]?.value === state.value) this.history.length = this.at--;
    this.building = composing;
    const tidy = layer.lastChild === this.end && [...layer.childNodes].every((n) => this.gaps.has(n) ? n.textContent === GAP : n instanceof Text || n === this.end || this.breaks.has(n) || n.dataset.pastemath) && this.formulas.every((f) => f.previousSibling instanceof Text && f.nextSibling instanceof Text);
    if (!tidy && !composing) this.show(state);
    if (news) this.tell(state.value);
  }
  /** What browsers do in different ways, or wrong beside a formula, is done here. The rest is theirs, so that spelling and other keyboards work. */
  beforeInput(event) {
    const { inputType: type } = event;
    event.stopPropagation();
    if (!this.area.dispatchEvent(new InputEvent("beforeinput", event)) || !this.open) return event.preventDefault();
    const { from, to } = this.state();
    if (event.isComposing) return;
    if (type === "insertParagraph" || type === "insertLineBreak") this.insert("\n");
    else if (type === "historyUndo" || type === "historyRedo") this.step(type === "historyUndo" ? -1 : 1);
    else if (type === "insertText" && event.data && from !== to) this.insert(event.data);
    else if (!(type === "deleteContentBackward" && this.erase(-1)) && !(type === "deleteContentForward" && this.erase(1))) return;
    event.preventDefault();
  }
  step(by) {
    const state = this.history[this.at + by];
    if (!state || this.locked) return;
    this.at += by;
    this.edited.when = 0;
    this.show(state);
    this.tell(state.value);
    this.reveal();
  }
  paste(event) {
    event.stopPropagation();
    if (!event.clipboardData) return;
    const copy = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: event.clipboardData });
    if (!this.area.dispatchEvent(copy)) return event.preventDefault();
    event.preventDefault();
    this.learn(event.clipboardData);
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/gu, "\n");
    if (text) this.insert(text);
  }
  /** Copies the LaTeX of what is selected, together with how it looks. */
  copy(event) {
    event.stopPropagation();
    const { value, from, to } = this.state();
    if (!event.clipboardData || from === to) return;
    event.preventDefault();
    const text = value.slice(from, to);
    const doc = this.area.ownerDocument.implementation.createHTMLDocument("");
    for (const part of split(text)) {
      const math = typeof part === "string" ? null : this.draw(part);
      const piece = doc.createElement("span");
      piece.innerText = typeof part === "string" ? part : part.source;
      if (math) pack(piece, math);
      doc.body.append(piece);
    }
    event.clipboardData.setData("text/plain", text);
    if (doc.querySelector("[data-pastemath]")) event.clipboardData.setData("text/html", doc.body.innerHTML);
    if (event.type === "cut") this.erase(1);
  }
  /** The page listens for keys on the textarea, for example for Enter to send. It hears them there and can keep them. */
  key(event) {
    event.stopPropagation();
    const copy = new KeyboardEvent(event.type, event);
    for (const name2 of ["keyCode", "which", "charCode"]) if (copy[name2] !== event[name2]) Object.defineProperty(copy, name2, { value: event[name2] });
    copy.preventDefault();
    let kept = event.defaultPrevented;
    Object.defineProperties(copy, { defaultPrevented: { get: () => kept }, preventDefault: { value: () => void (kept = true) } });
    this.area.dispatchEvent(copy);
    if (kept) return event.preventDefault();
    if (event.type !== "keydown" || !this.open || event.altKey || event.isComposing) return;
    const name = event.key.toLowerCase();
    const by = keysOf(event);
    if (by) {
      event.preventDefault();
      this.step(by);
    } else if (event.metaKey || event.ctrlKey) {
      return;
    } else if (name === "backspace" || name === "delete") {
      if (this.erase(name === "delete" ? 1 : -1)) event.preventDefault();
    } else if (name === "arrowleft" || name === "arrowright") {
      const now = this.area.ownerDocument.getSelection();
      const [anchor, head] = [this.offset(now.anchorNode, now.anchorOffset), this.offset(now.focusNode, now.focusOffset)];
      const side = name === "arrowright" === (this.layer.style.direction !== "rtl") ? 1 : -1;
      const beside = event.shiftKey || anchor === head ? this.beside(head, side) : 0;
      if (!beside) return;
      event.preventDefault();
      const to = head + side * beside;
      this.select(event.shiftKey ? anchor : to, to);
    }
  }
  /** A textarea keeps its caret when the focus goes. Chrome still has it by then, and WebKit doesn't, so it is also kept when it moves. */
  keepCaret(focused) {
    const { from, to } = this.state(focused);
    Object.assign(this.history[this.at], { from, to });
  }
  /** For the page, the focus never leaves the textarea while it is in the layer. */
  focusMoved(event) {
    const { area, layer } = this;
    const { target, relatedTarget: other, type } = event;
    if (target !== area && target !== layer) return;
    if (target === area && other === layer || target === layer && other === area) event.stopImmediatePropagation();
    const [here, away] = [type === "focus", type === "blur"];
    if (target === area) {
      if (here && this.open) this.focus();
      return;
    }
    if (here) {
      this.left = area.value;
      for (const [name, value] of this.ring) area.style.setProperty(name, value);
    }
    if (away) this.keepCaret(true);
    if (other === area) return;
    event.stopImmediatePropagation();
    if (away) {
      for (const [name, value, priority] of this.before.slice(4)) area.style.setProperty(name, value, priority);
      if (this.left !== area.value) area.dispatchEvent(new Event("change", { bubbles: true }));
    }
    area.dispatchEvent(new FocusEvent(type, { bubbles: type.startsWith("focusi") || type === "focusout", relatedTarget: other }));
  }
  /** Makes the textarea as high as the layer needs, within the page's own limits. */
  size(height) {
    const { area, layer } = this;
    for (const name of ["min-height", "max-height", "overflow"]) area.style.removeProperty(name);
    const own = area.offsetHeight;
    if (height !== void 0 && own !== height) this.grows = true;
    const style = area.ownerDocument.defaultView.getComputedStyle(area);
    const border = area.offsetHeight - area.clientHeight;
    const outside = style.boxSizing === "border-box" ? 0 : border + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const limit = (value, none) => value.endsWith("px") ? parseFloat(value) + outside : none;
    const top = Math.min(limit(style.maxHeight, Infinity), area.scrollHeight > area.clientHeight + 2 && this.grows ? own : Infinity);
    this.place();
    layer.style.height = "0";
    const needed = layer.scrollHeight + border;
    const to = this.grows ? Math.max(limit(style.minHeight, 0), Math.min(top, needed)) : own;
    for (const name of ["min-height", "max-height"]) area.style.setProperty(name, `${to - outside}px`, "important");
    area.style.setProperty("overflow", "hidden", "important");
    this.place();
  }
  /** Lays the layer exactly over the textarea. */
  place() {
    const { area, layer } = this;
    if (!this.open) return;
    const style = area.ownerDocument.defaultView.getComputedStyle(area);
    for (const name of SHARED) {
      const value = style.getPropertyValue(name);
      if (layer.style.getPropertyValue(name) !== value) layer.style.setProperty(name, value);
    }
    const now = { left: parseFloat(layer.style.left) || 0, top: parseFloat(layer.style.top) || 0 };
    Object.assign(layer.style, { width: `${area.offsetWidth}px`, height: `${area.offsetHeight}px`, left: `${now.left}px`, top: `${now.top}px` });
    const [to, is] = [area.getBoundingClientRect(), layer.getBoundingClientRect()];
    const scale = to.width / area.offsetWidth || 1;
    for (const side of ["left", "top"]) if (Math.abs(to[side] - is[side]) > 0.01) layer.style[side] = `${now[side] + (to[side] - is[side]) / scale}px`;
    if (layer.offsetWidth === this.fitted) return;
    this.fitted = layer.offsetWidth;
    this.fit();
  }
};

// node_modules/textglide/dist/geometry.js
var rectBottom = (r) => r.y + r.height;
function overlapLen(a, lenA, b, lenB) {
  return Math.max(0, Math.min(a + lenA, b + lenB) - Math.max(a, b));
}
function isValidRect(r) {
  return Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.width) && Number.isFinite(r.height) && r.width > 0 && r.height > 0;
}
var ObstacleGrid = class {
  buckets = /* @__PURE__ */ new Map();
  bucketSize;
  constructor(obstacles, bucketSize) {
    this.bucketSize = Math.max(1e-4, bucketSize);
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!isValidRect(o))
        continue;
      const b0 = Math.floor(o.y / this.bucketSize);
      const b1 = Math.floor(rectBottom(o) / this.bucketSize);
      for (let b = b0; b <= b1; b++) {
        let list = this.buckets.get(b);
        if (!list) {
          list = [];
          this.buckets.set(b, list);
        }
        list.push(o);
      }
    }
  }
  get isEmpty() {
    return this.buckets.size === 0;
  }
  /** True if `r` overlaps zero obstacles beyond `tol` on both axes. */
  isClear(r, tol) {
    if (!this.buckets.size)
      return true;
    const b0 = Math.floor(r.y / this.bucketSize);
    const b1 = Math.floor(rectBottom(r) / this.bucketSize);
    for (let b = b0; b <= b1; b++) {
      const list = this.buckets.get(b);
      if (!list)
        continue;
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        if (overlapLen(r.x, r.width, o.x, o.width) > tol && overlapLen(r.y, r.height, o.y, o.height) > tol) {
          return false;
        }
      }
    }
    return true;
  }
};

// node_modules/textglide/dist/silhouette.js
var round = (n) => Math.round(n * 1e3) / 1e3;
var key = (p) => `${p.x},${p.y}`;
var fmt = (p) => `${round(p.x)} ${round(p.y)}`;
function mergeIntervals(intervals) {
  const merged = [];
  for (const interval of intervals.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && interval[0] <= last[1])
      last[1] = Math.max(last[1], interval[1]);
    else
      merged.push([interval[0], interval[1]]);
  }
  return merged;
}
function subtractIntervals(a, b) {
  const result = [];
  let first = 0;
  for (const [left, right] of a) {
    let start = left;
    while (first < b.length && b[first][1] <= left)
      first++;
    for (let i = first; i < b.length && b[i][0] < right; i++) {
      if (b[i][0] > start)
        result.push([start, b[i][0]]);
      start = Math.max(start, b[i][1]);
    }
    if (start < right)
      result.push([start, right]);
  }
  return result;
}
function simplifyContour(points) {
  const deduped = [];
  for (const p of points) {
    const prev = deduped.at(-1);
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-3) {
      deduped.push(p);
    }
  }
  while (deduped.length > 1 && Math.hypot(deduped[0].x - deduped[deduped.length - 1].x, deduped[0].y - deduped[deduped.length - 1].y) <= 1e-3) {
    deduped.pop();
  }
  if (deduped.length < 3)
    return [];
  return deduped.filter((p, i) => {
    const a = deduped[(i + deduped.length - 1) % deduped.length];
    const b = deduped[(i + 1) % deduped.length];
    return Math.abs((p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x)) > 1e-4;
  });
}
function roundedContour(rawPoints, radius) {
  const points = simplifyContour(rawPoints);
  if (points.length < 3)
    return "";
  const corners = [];
  for (let i = 0; i < points.length; i++) {
    const vertex = points[i];
    const prev = points[(i + points.length - 1) % points.length];
    const next = points[(i + 1) % points.length];
    const incoming = Math.hypot(vertex.x - prev.x, vertex.y - prev.y);
    const outgoing = Math.hypot(next.x - vertex.x, next.y - vertex.y);
    if (incoming <= 1e-4 || outgoing <= 1e-4)
      continue;
    const convex = (vertex.x - prev.x) * (next.y - vertex.y) - (vertex.y - prev.y) * (next.x - vertex.x) > 0;
    const r = Math.min(convex ? radius : radius / 2, incoming / 2, outgoing / 2);
    corners.push({
      vertex,
      before: {
        x: vertex.x + (prev.x - vertex.x) * r / incoming,
        y: vertex.y + (prev.y - vertex.y) * r / incoming
      },
      after: {
        x: vertex.x + (next.x - vertex.x) * r / outgoing,
        y: vertex.y + (next.y - vertex.y) * r / outgoing
      }
    });
  }
  if (corners.length < 3)
    return "";
  return `M ${fmt(corners[0].before)} ${corners.map((c) => `L ${fmt(c.before)} Q ${fmt(c.vertex)} ${fmt(c.after)}`).join(" ")} Z`;
}
var SNAP_PX = 0.5;
function snapEdges(boxes, low, high, obstacles) {
  const edges = boxes.flatMap((box) => [
    { box, side: low, at: box[low] },
    { box, side: high, at: box[high] }
  ]);
  edges.sort((a, b) => a.at - b.at);
  for (let start = 0, end; start < edges.length; start = end) {
    end = start + 1;
    while (end < edges.length && edges[end].at - edges[start].at <= SNAP_PX)
      end++;
    const from = edges[start].at;
    const to = edges[end - 1].at;
    if (from === to)
      continue;
    const group = edges.slice(start, end);
    if (group.some(({ box, side }) => side === low && box[high] <= to))
      continue;
    const isSafe = (target2) => group.every(({ box, side, at }) => {
      const grown = side === low ? at - target2 : target2 - at;
      if (grown <= 0)
        return true;
      const near = Math.min(at, target2);
      return obstacles.isClear(low === "x" ? { x: near, y: box.y, width: grown, height: box.bottom - box.y } : { x: box.x, y: near, width: box.right - box.x, height: grown }, 0);
    });
    const target = isSafe(from) ? from : isSafe(to) ? to : null;
    if (target === null)
      continue;
    for (const { box, side } of group)
      box[side] = target;
  }
}
function buildHighlightSilhouette(rects, page, obstacles = []) {
  if (!(page.width > 0 && page.height > 0))
    return { path: "", markers: [] };
  const validRects = rects.filter(isValidRect);
  if (!validRects.length)
    return { path: "", markers: [] };
  let estimatedEm;
  if (page.lineEm !== void 0 && Number.isFinite(page.lineEm) && page.lineEm > 0) {
    estimatedEm = page.lineEm;
  } else {
    const rawHeights = validRects.map((r) => r.height * page.height).sort((a, b) => a - b);
    estimatedEm = rawHeights[Math.floor(rawHeights.length * 0.25)];
  }
  const lineEm = Math.max(8, Math.min(32, estimatedEm));
  const scale = page.scale ?? Math.max(0.5, lineEm / 14);
  const padX = Math.max(2, lineEm * 0.14);
  const padXSteps = [padX, padX * 0.75, padX * 0.5, padX * 0.25];
  const padY = Math.max(1.75, lineEm * 0.14);
  const tightPadY = Math.max(0.75, lineEm * 0.06);
  const obstaclePx = obstacles.filter(isValidRect).map((o) => ({
    x: o.x * page.width,
    y: o.y * page.height,
    width: o.width * page.width,
    height: o.height * page.height
  }));
  const obstacleGrid = new ObstacleGrid(obstaclePx, Math.max(12, lineEm * 2));
  const obstacleTol = Math.max(0.5, lineEm * 0.06);
  const boxes = validRects.map((r) => {
    const baseX = r.x * page.width;
    const baseY = r.y * page.height;
    const baseR = (r.x + r.width) * page.width;
    const baseB = (r.y + r.height) * page.height;
    const sidePad = (edge, side) => padXSteps.find((p) => {
      const reach = 2 * p + obstacleTol;
      return obstacleGrid.isClear({ x: side < 0 ? edge - reach : edge, y: baseY, width: reach, height: baseB - baseY }, obstacleTol);
    }) ?? 0;
    const tryPadTop = (p) => {
      const cy = Math.max(0, baseY - p);
      return obstacleGrid.isClear({ x: baseX, y: cy, width: baseR - baseX, height: baseY - cy }, obstacleTol) ? cy : null;
    };
    const tryPadBottom = (p) => {
      const cb = Math.min(page.height, baseB + p);
      return obstacleGrid.isClear({ x: baseX, y: baseB, width: baseR - baseX, height: cb - baseB }, obstacleTol) ? cb : null;
    };
    const x = Math.max(0, baseX - sidePad(baseX, -1));
    const right = Math.min(page.width, baseR + sidePad(baseR, 1));
    const y = tryPadTop(padY) ?? tryPadTop(tightPadY) ?? baseY;
    const bottom = tryPadBottom(padY) ?? tryPadBottom(tightPadY) ?? baseB;
    return {
      x: round(x),
      y: round(y),
      right: round(right),
      bottom: round(bottom)
    };
  }).filter((r) => r.right > r.x && r.bottom > r.y).sort((a, b) => a.y - b.y || a.x - b.x);
  if (!boxes.length)
    return { path: "", markers: [] };
  snapEdges(boxes, "x", "right", obstacleGrid);
  snapEdges(boxes, "y", "bottom", obstacleGrid);
  boxes.sort((a, b) => a.y - b.y || a.x - b.x);
  const bridges = [];
  const maxBridgeGap = Math.max(14 * scale, lineEm * 1.65);
  const tightLeadingGap = lineEm * 0.65;
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    const limitY = a.bottom + maxBridgeGap;
    let firstRowMiddle = Infinity;
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (b.y > limitY || b.y >= firstRowMiddle)
        break;
      const x = Math.max(a.x, b.x);
      const r = Math.min(a.right, b.right);
      const bridgeWidth = r - x;
      if (bridgeWidth <= 0)
        continue;
      const gap = b.y - a.bottom;
      if (firstRowMiddle === Infinity && (gap > 0 || b.bottom > a.bottom + lineEm * 0.5)) {
        firstRowMiddle = (b.y + b.bottom) / 2;
      }
      if (gap <= 0)
        continue;
      if (gap > tightLeadingGap && bridgeWidth < Math.max(lineEm * 3, gap * 2.2)) {
        continue;
      }
      if (!obstacleGrid.isClear({ x, y: a.bottom, width: bridgeWidth, height: gap }, obstacleTol)) {
        continue;
      }
      bridges.push({ x, right: r, y: a.bottom, bottom: b.y });
    }
  }
  for (const bridge of bridges)
    boxes.push(bridge);
  boxes.sort((a, b) => a.y - b.y);
  const ys = [...new Set(boxes.flatMap((r) => [r.y, r.bottom]))].sort((a, b) => a - b);
  const edges = [];
  let previous = [];
  let boxCursor = 0;
  let active = [];
  for (let i = 0; i < ys.length; i++) {
    const y = ys[i];
    const nextY = ys[i + 1];
    while (boxCursor < boxes.length && boxes[boxCursor].y <= y) {
      active.push(boxes[boxCursor++]);
    }
    if (active.length) {
      active = active.filter((b) => b.bottom > y);
    }
    const current = nextY === void 0 ? [] : mergeIntervals(active.filter((b) => b.bottom >= nextY).map((r) => [r.x, r.right]));
    for (const [l, r] of subtractIntervals(current, previous)) {
      edges.push({ a: { x: l, y }, b: { x: r, y } });
    }
    for (const [l, r] of subtractIntervals(previous, current)) {
      edges.push({ a: { x: r, y }, b: { x: l, y } });
    }
    if (nextY !== void 0) {
      for (const [l, r] of current) {
        edges.push({ a: { x: r, y }, b: { x: r, y: nextY } });
        edges.push({ a: { x: l, y: nextY }, b: { x: l, y } });
      }
    }
    previous = current;
  }
  const outgoing = /* @__PURE__ */ new Map();
  for (const edge of edges) {
    const k = key(edge.a);
    const list = outgoing.get(k);
    if (list)
      list.push(edge);
    else
      outgoing.set(k, [edge]);
  }
  const used = /* @__PURE__ */ new Set();
  const contours = [];
  for (const first of edges) {
    if (used.has(first))
      continue;
    const pts = [];
    let edge = first;
    while (edge && !used.has(edge)) {
      used.add(edge);
      pts.push(edge.a);
      if (key(edge.b) === key(first.a))
        break;
      const dx = edge.b.x - edge.a.x;
      const dy = edge.b.y - edge.a.y;
      const candidates = (outgoing.get(key(edge.b)) ?? []).filter((e) => !used.has(e));
      candidates.sort((a, b) => {
        const turn = (e) => Math.atan2(dx * (e.b.y - e.a.y) - dy * (e.b.x - e.a.x), dx * (e.b.x - e.a.x) + dy * (e.b.y - e.a.y));
        return turn(b) - turn(a);
      });
      edge = candidates[0];
    }
    const simplified = simplifyContour(pts);
    if (simplified.length >= 4)
      contours.push(simplified);
  }
  const paths = [];
  const outerBounds = [];
  const cornerRadius = Math.max(3, Math.min(6, lineEm * 0.28));
  for (const pts of contours) {
    let top = Infinity;
    let bot = -Infinity;
    let left = Infinity;
    let rightEdge = -Infinity;
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const n = pts[(i + 1) % pts.length];
      if (p.y < top)
        top = p.y;
      if (p.y > bot)
        bot = p.y;
      if (p.x < left)
        left = p.x;
      if (p.x > rightEdge)
        rightEdge = p.x;
      area += p.x * n.y - n.x * p.y;
    }
    if (area > 0) {
      outerBounds.push({ left, right: rightEdge, top, bottom: bot });
    }
    const d = roundedContour(pts, cornerRadius);
    if (d)
      paths.push(d);
  }
  const maxRailGap = Math.max(24 * scale, lineEm * 2.4);
  const railGroups = [];
  for (const b of outerBounds.sort((a, c) => a.top - c.top || a.left - c.left)) {
    const existing = railGroups.find((g) => Math.min(g.right, b.right) - Math.max(g.left, b.left) > lineEm * 0.6 && b.top - g.bottom <= maxRailGap);
    if (existing) {
      existing.left = Math.min(existing.left, b.left);
      existing.right = Math.max(existing.right, b.right);
      existing.top = Math.min(existing.top, b.top);
      existing.bottom = Math.max(existing.bottom, b.bottom);
    } else {
      railGroups.push({ ...b });
    }
  }
  const markers = [];
  for (const g of railGroups) {
    if (g.bottom - g.top > lineEm * 1.9 && g.right - g.left > lineEm * 4.5) {
      markers.push({
        x: Math.max(2, g.left - Math.max(6, lineEm * 0.48)),
        top: g.top + 3,
        bottom: g.bottom - 3
      });
    }
  }
  return { path: paths.join(" "), markers };
}

// src/outline.ts
var cut = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
var join = (a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });
var isEmpty = (box) => box.right <= box.left || box.bottom <= box.top;
var inLine = (a, b) => [[a, b], [b, a]].some(([one, two]) => {
  const middle = (one.top + one.bottom) / 2;
  return middle > two.top && middle < two.bottom;
});
var hasColumns = (style) => style.columnCount !== "auto" || style.columnWidth !== "auto";
var cutsOff = (style) => hasColumns(style) || style.overflowX !== "visible" || style.overflowY !== "visible" || style.clipPath !== "none" || /paint|strict|content/u.test(style.contain) || (style.contentVisibility || "visible") !== "visible";
var isPlace = (style) => style.position !== "static" || [style.transform, style.translate, style.rotate, style.scale, style.perspective, style.filter, style.backdropFilter].some((value) => value && value !== "none") || /paint|layout|strict|content/u.test(style.contain) || (style.contentVisibility || "visible") !== "visible";
function placedBy(host) {
  for (let at = host; at; at = at.parentElement) if (isPlace(getComputedStyle(at))) return at;
  return host.ownerDocument.documentElement;
}
function linesOf(formula) {
  const lines = [];
  for (const part of formula.querySelectorAll(".katex-html .base")) {
    const box = part.getBoundingClientRect();
    const last = lines.at(-1);
    if (last && inLine(last, box)) lines[lines.length - 1] = join(last, box);
    else lines.push(box);
  }
  for (const number of formula.querySelectorAll(".katex-html > .tag")) lines.push(number.getBoundingClientRect());
  return lines.length ? lines : [visiblePart(formula).getBoundingClientRect()];
}
function level(boxes, em) {
  const lines = [];
  for (const part of boxes) {
    const line = lines.at(-1);
    if (!line || !inLine(line.box, part)) lines.push({ box: part, parts: [part] });
    else {
      line.parts.push(part);
      const near = (a, b) => Math.abs(a - b) < em / 2;
      const base = near(line.box.top, part.top) && near(line.box.bottom, part.bottom) ? join(line.box, part) : part.bottom - part.top < line.box.bottom - line.box.top ? part : line.box;
      line.box = base;
    }
  }
  return lines.flatMap(({ box: { top, bottom }, parts }) => parts.map((part) => join(part, { ...part, top, bottom })));
}
var STYLES = `
:root::selection, :root :not(input, textarea)::selection { background: transparent !important; color: currentcolor !important; }
@media print { [data-pastemath-outline] { display: none !important; } }`;
var Outline = class {
  svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  path = this.svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  /** Not to be seen. It tells where the outline's corner is and how much the page is scaled there. */
  ruler = this.svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "rect"));
  styles = new CSSStyleSheet();
  constructor() {
    this.styles.replaceSync(STYLES);
    this.svg.dataset.pastemathOutline = "";
    this.svg.setAttribute("aria-hidden", "true");
    this.svg.style.cssText = "position:absolute;display:block;left:0;top:0;width:1px;height:1px;min-width:0;max-width:none;margin:0;overflow:visible;pointer-events:none;fill:var(--textglide-color,#1683d8);stroke:var(--textglide-color,#1683d8)";
    this.ruler.setAttribute("width", "100");
    this.ruler.setAttribute("height", "200");
    this.ruler.style.cssText = "visibility:hidden;stroke:none";
    this.path.style.cssText = "fill:inherit;stroke:inherit;stroke-width:1.5px;stroke-linejoin:round";
  }
  /** Follows the selection until `signal` says stop. */
  watch(signal) {
    if (CSS.supports("-webkit-touch-callout", "none")) return;
    let frame = 0;
    let around = null;
    const draw = () => {
      frame = 0;
      const now = getSelection();
      const area = this.show(now && now.rangeCount === 1 && !now.isCollapsed ? now.getRangeAt(0) : null);
      if (area === around) return;
      around = area;
      resized.disconnect();
      changed.disconnect();
      if (!area) return;
      resized.observe(area);
      changed.observe(area, { childList: true, characterData: true, attributeFilter: ["class", "style"], subtree: true });
    };
    const later = () => void (frame ||= requestAnimationFrame(draw));
    const resized = new ResizeObserver(later);
    const changed = new MutationObserver((changes) => {
      const isOwn = ({ target, addedNodes, removedNodes }) => this.svg.contains(target) || addedNodes.length + removedNodes.length === 1 && (addedNodes[0] ?? removedNodes[0]) === this.svg;
      if (!this.svg.isConnected || !changes.every(isOwn)) later();
    });
    document.addEventListener("selectionchange", later, { signal });
    addEventListener("resize", () => around && later(), { signal });
    addEventListener("scroll", () => around && later(), { capture: true, passive: true, signal });
    signal.addEventListener("abort", () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      changed.disconnect();
      this.show(null);
    });
  }
  /** Draws the outline around a range, or takes it away. Returns the paragraph, or more, that all of it is in. */
  show(range) {
    const area = range && !matchMedia("(forced-colors: active)").matches ? this.draw(range) : null;
    const sheets = document.adoptedStyleSheets;
    if (area && !sheets.includes(this.styles)) document.adoptedStyleSheets = [...sheets, this.styles];
    if (!area && sheets.includes(this.styles)) document.adoptedStyleSheets = sheets.filter((sheet) => sheet !== this.styles);
    if (!area) this.svg.remove();
    return area;
  }
  draw(range) {
    const { top, takes } = takenBy(range);
    let area = top;
    while (area && /^(inline|contents)/u.test(getComputedStyle(area).display) && area.parentElement) area = area.parentElement;
    if (!top || !area || top.closest("[data-pastemath=off]") || top.isContentEditable && !top.closest("[data-pastemath=field]")) return null;
    const { innerHeight: height } = window;
    const near = { left: -Infinity, top: -height, right: Infinity, bottom: 2 * height };
    const host = this.hostIn(area, takes, near);
    if (!host) return null;
    const place = placedBy(host);
    const boxes = [];
    const add = (box, within2) => {
      const seen = cut(box, within2);
      if (!isEmpty(seen)) boxes.push(seen);
    };
    const inside = (node, style2, within2) => cutsOff(style2) && !node.contains(place) ? cut(within2, node.getBoundingClientRect()) : within2;
    const visit = (node, within2) => {
      if (!range.intersectsNode(node)) return;
      if (node instanceof Text) {
        for (const box2 of clip(range, node).getClientRects()) add(box2, within2);
        return;
      }
      if (!(node instanceof Element) || node.matches(SKIPPED)) return;
      const box = node.getBoundingClientRect();
      if (box.height && (box.bottom < near.top || box.top > near.bottom)) return;
      const style2 = getComputedStyle(node);
      if (!isRead(node, style2)) return;
      if (node.matches(FORMULA)) {
        const here = inside(node, style2, within2);
        if (takes(node)) for (const line of linesOf(node)) add(line, here);
      } else if (node.matches("img, video, canvas")) add(box, within2);
      else for (const child of node.childNodes) visit(child, inside(node, style2, within2));
    };
    let within = near;
    for (let at = top; at; at = at.parentElement) {
      const style2 = getComputedStyle(at);
      if (hasColumns(style2)) return null;
      within = inside(at, style2, within);
    }
    for (const child of top.childNodes) visit(child, within);
    if (!boxes.length) return null;
    if (this.svg.parentNode !== host) host.append(this.svg);
    const { left, top: up, width, height: tall } = this.ruler.getBoundingClientRect();
    const zoom = width / 100;
    if (!zoom || Math.abs(tall / width - 2) > 0.02) return null;
    const style = getComputedStyle(host.parentElement);
    const em = parseFloat(style.fontSize);
    const lines = level(boxes, em * zoom);
    const all = lines.reduce(join);
    const [x, y] = [all.left - em * zoom, all.top - em * zoom];
    const size = { width: (all.right - x) / zoom + em, height: (all.bottom - y) / zoom + em, lineEm: em };
    const part = (box) => ({ x: (box.left - x) / zoom / size.width, y: (box.top - y) / zoom / size.height, width: (box.right - box.left) / zoom / size.width, height: (box.bottom - box.top) / zoom / size.height });
    const { path } = buildHighlightSilhouette(lines.map(part), size, this.beside(range).map(part));
    this.path.setAttribute("d", path);
    this.path.setAttribute("transform", `translate(${(x - left) / zoom} ${(y - up) / zoom})`);
    const dark = isLight(style.color);
    this.svg.style.opacity = `var(--textglide-opacity,${dark ? 0.4 : 0.14})`;
    this.svg.style.mixBlendMode = dark ? "screen" : "multiply";
    return area;
  }
  /**
   * The formula that the outline can lie in. It has to be seen, and nothing between it and the paragraph may cut it off.
   * One that is selected and near is best. Without any formula that has its LaTeX, the page's math isn't ours.
   */
  hostIn(area, takes, near) {
    let host = null;
    let best = 0;
    let ours = false;
    for (const formula of area.querySelectorAll(FORMULA)) {
      if (formula.parentElement.closest(FORMULA)) continue;
      const box = formula.getBoundingClientRect();
      const to = formula.closest("[data-pastemath]") ?? formula;
      ours ||= to !== formula || texOf(formula) !== void 0;
      const rank = 1 + (isEmpty(cut(box, near)) ? 0 : 2) + (takes(formula) ? 1 : 0);
      if (rank <= best || isEmpty(box) || to.localName === "math" || !(to.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true)) continue;
      let free = true;
      for (let at = placedBy(to); at && at !== area && area.contains(at); at = at.parentElement) free &&= !cutsOff(getComputedStyle(at));
      if (free) [host, best] = [to, rank];
      if (best === 4 && ours) break;
    }
    return ours ? host : null;
  }
  /** The letters right before and after the selection. The outline leaves them their half of the space. */
  beside(range) {
    const { startContainer: first, startOffset: from, endContainer: last, endOffset: to } = range;
    const rest = document.createRange();
    const boxes = [];
    for (const [node, a, z] of [[first, 0, from], [last, to, Infinity]]) {
      if (!(node instanceof Text) || node.parentElement.closest(FORMULA)) continue;
      rest.setStart(node, a);
      rest.setEnd(node, Math.min(z, node.length));
      boxes.push(...rest.getClientRects());
    }
    return boxes;
  }
};
var shades = /* @__PURE__ */ new Map();
function isLight(color) {
  let light = shades.get(color);
  if (light === void 0) {
    const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    shades.set(color, light = r * 0.3 + g * 0.59 + b * 0.11 > 140);
  }
  return light;
}

// src/pastemath.ts
var OFF = "[data-pastemath=off]";
var key2 = ({ tex, display }) => (display ? "$$" : "$") + tex;
function drawer(drawn, render) {
  return (latex) => {
    let made = drawn.get(key2(latex));
    const twin = made ?? [...document.querySelectorAll(FORMULA)].find((f) => texOf(f) === latex.tex && isDisplay(f) === latex.display && !f.closest("[data-pastemath]"));
    if (!made && render && (twin || latex.sure)) {
      const box = document.createElement("span");
      try {
        render(latex.tex, box, latex.display);
        if (box.firstChild) made = box;
      } catch {
      }
    }
    made ??= twin?.querySelector(".katex") ?? twin;
    if (made) drawn.set(key2(latex), made);
    const copy = made?.cloneNode(true);
    copy?.querySelector("[data-pastemath-outline]")?.remove();
    return copy ?? null;
  };
}
function selectedText() {
  const now = getSelection();
  if (!now?.rangeCount || now.isCollapsed) return "";
  return (readRange(now.getRangeAt(0))?.text ?? now.toString()).trim();
}
function drawMath(text, element, render) {
  const draw = drawer(/* @__PURE__ */ new Map(), render);
  element.replaceChildren(...split(text).map((part) => {
    if (typeof part === "string") return part.replaceAll("\\$", "$");
    const math = draw(part);
    if (!math || !part.display || !math.matches(".katex")) return math ?? part.source;
    const line = document.createElement("span");
    line.className = "katex-display";
    line.append(math);
    return line;
  }));
}
function pastemath({ render, outline = true } = {}) {
  const abort = new AbortController();
  const { signal } = abort;
  const drawn = /* @__PURE__ */ new Map();
  const fields = /* @__PURE__ */ new Map();
  const pasts = /* @__PURE__ */ new WeakMap();
  const draw = drawer(drawn, render);
  const onCopy = (event) => {
    if (event.defaultPrevented || !event.clipboardData) return;
    const now = getSelection();
    if (!now || now.rangeCount !== 1 || now.isCollapsed) return;
    const range = now.getRangeAt(0);
    const common = range.commonAncestorContainer;
    const parent = common instanceof HTMLElement ? common : common.parentElement;
    if (parent?.isContentEditable || parent?.closest(OFF)) return;
    const copy = readRange(range);
    if (!copy) return;
    event.clipboardData.setData("text/plain", copy.text);
    event.clipboardData.setData("text/html", copy.html);
    event.preventDefault();
  };
  const onPaste = (event) => {
    const area = event.target;
    if (event.defaultPrevented || !event.clipboardData || !(area instanceof HTMLTextAreaElement) || area.readOnly || area.disabled || area.closest(OFF) || fields.has(area)) return;
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/gu, "\n");
    learn(event.clipboardData);
    if (!split(text).some((part) => typeof part !== "string" && draw(part))) return;
    const [from, to] = [area.selectionStart, area.selectionEnd];
    if (area.maxLength >= 0 && area.value.length - (to - from) + text.length > area.maxLength) return;
    event.preventDefault();
    open(area).insert(text);
  };
  const open = (area, past) => {
    pasts.delete(area);
    const field = new Field(area, draw, learn, (past2) => {
      fields.delete(area);
      if (past2) pasts.set(area, past2);
    }, past);
    fields.set(area, field);
    return field;
  };
  const onKey = (event) => {
    const area = event.target;
    const past = pasts.get(area);
    const by = keysOf(event);
    if (event.defaultPrevented || !past || !by || !past.history[past.at + by] || area.value !== past.history[past.at].value || area.readOnly) return;
    event.preventDefault();
    open(area, past).step(by);
  };
  const learn = (data) => {
    const html = data.getData("text/html");
    if (!html.includes("data-pastemath")) return;
    for (const piece of new DOMParser().parseFromString(html, "text/html").querySelectorAll("[data-pastemath]")) {
      const [latex] = split(piece.textContent.trim());
      if (!latex || typeof latex === "string" || drawn.has(key2(latex)) || draw(latex)) continue;
      const math = cleanMath(piece.dataset.pastemath, document);
      if (math) drawn.set(key2(latex), math);
    }
  };
  if (outline) new Outline().watch(signal);
  document.addEventListener("copy", onCopy, { signal });
  document.addEventListener("paste", onPaste, { signal });
  document.addEventListener("keydown", onKey, { signal });
  return () => {
    abort.abort();
    for (const field of [...fields.values()]) field.close();
  };
}
export {
  drawMath,
  pastemath,
  selectedText
};
