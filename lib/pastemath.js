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
function readRange(range) {
  const common = range.commonAncestorContainer;
  const top = formulaAround(common)?.parentElement ?? (common instanceof Element ? common : common.parentElement);
  const meant = formulaAround(common) ?? (/[^\s\u200b]/u.test(range.toString()) ? null : formulaAround(range.startContainer));
  if (!top || ![...top.querySelectorAll(FORMULA)].some((f) => texOf(f) && (f === meant || holds(range, f)))) return null;
  const inert = top.ownerDocument.implementation.createHTMLDocument("");
  let text = "";
  const formulas = [];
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
    if (formula !== meant && !holds(range, formula)) return;
    const tex = texOf(formula);
    const display = isDisplay(formula);
    const mark = display ? "$$" : "$";
    if (tex) formulas.push(mark + tex + mark);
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
    if (node.matches(FORMULA)) return isSelectable(style2) ? visitFormula(node, into) : void 0;
    const button = node.localName === "button";
    if (button && !node.querySelector(FORMULA)) return;
    if (!button && !isSelectable(style2)) return;
    const copy = into.appendChild(button ? inert.createElement("span") : inert.importNode(node, false));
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
  const found = split(text.replaceAll(DOLLAR, "$")).flatMap((part) => typeof part === "string" ? [] : part.source);
  const dollar = found.join() === formulas.join() ? "$" : "\\$";
  return { text: text.replaceAll(DOLLAR, dollar), html: out.innerHTML.replaceAll(DOLLAR, dollar) };
}

// src/field.ts
var SHARED = "font-family font-size font-style font-weight font-stretch font-variant font-feature-settings font-variation-settings font-kerning line-height letter-spacing word-spacing text-align text-indent text-transform tab-size direction color caret-color cursor padding-top padding-right padding-bottom padding-left border-top-width border-right-width border-bottom-width border-left-width scroll-padding scrollbar-width scrollbar-color".split(" ");
function keysOf(event) {
  const name = event.key.toLowerCase();
  if (!(event.metaKey || event.ctrlKey) || event.altKey || name !== "z" && !(name === "y" && event.ctrlKey)) return 0;
  return name === "z" && !event.shiftKey ? -1 : 1;
}
var GAP = "\u200B";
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
    this.apply({ value: value.slice(0, start) + value.slice(Math.max(from, end)), from: start, to: start }, from === to);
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
    this.layer.replaceChildren(...nodes, this.end);
    this.layer.normalize();
    for (const formula of this.formulas) for (const side of ["before", "after"]) {
      if ((side === "before" ? formula.previousSibling : formula.nextSibling) instanceof Text) continue;
      const gap = doc.createTextNode(GAP);
      this.gaps.add(gap);
      formula[side](gap);
    }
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
  }
};

// src/pastemath.ts
function pastemath({ render } = {}) {
  const abort = new AbortController();
  const { signal } = abort;
  const drawn = /* @__PURE__ */ new Map();
  const fields = /* @__PURE__ */ new Map();
  const pasts = /* @__PURE__ */ new WeakMap();
  const key = ({ tex, display }) => (display ? "$$" : "$") + tex;
  const draw = (latex) => {
    let made = drawn.get(key(latex));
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
    if (made) drawn.set(key(latex), made);
    return made?.cloneNode(true) ?? null;
  };
  const onCopy = (event) => {
    if (event.defaultPrevented || !event.clipboardData) return;
    const now = getSelection();
    if (!now || now.rangeCount !== 1 || now.isCollapsed) return;
    const range = now.getRangeAt(0);
    const common = range.commonAncestorContainer;
    if ((common instanceof HTMLElement ? common : common.parentElement)?.isContentEditable) return;
    const copy = readRange(range);
    if (!copy) return;
    event.clipboardData.setData("text/plain", copy.text);
    event.clipboardData.setData("text/html", copy.html);
    event.preventDefault();
  };
  const onPaste = (event) => {
    const area = event.target;
    if (event.defaultPrevented || !event.clipboardData || !(area instanceof HTMLTextAreaElement) || area.readOnly || area.disabled || fields.has(area)) return;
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
      if (!latex || typeof latex === "string" || drawn.has(key(latex)) || draw(latex)) continue;
      const math = cleanMath(piece.dataset.pastemath, document);
      if (math) drawn.set(key(latex), math);
    }
  };
  document.addEventListener("copy", onCopy, { signal });
  document.addEventListener("paste", onPaste, { signal });
  document.addEventListener("keydown", onKey, { signal });
  return () => {
    abort.abort();
    for (const field of [...fields.values()]) field.close();
  };
}
export {
  pastemath
};
