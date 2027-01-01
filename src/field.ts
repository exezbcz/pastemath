import { pack, split, type Latex } from "./formula";

export type Draw = (latex: Latex) => Element | null;

/** What of the textarea's look the layer over it has to share, so that the text stays where it was. */
const SHARED = "font-family font-size font-style font-weight font-stretch font-variant font-feature-settings font-variation-settings font-kerning line-height letter-spacing word-spacing text-align text-indent text-transform tab-size direction color caret-color cursor padding-top padding-right padding-bottom padding-left border-top-width border-right-width border-bottom-width border-left-width scroll-padding scrollbar-width scrollbar-color".split(" ");

type State = { value: string; from: number; to: number };

/** What was typed and pasted, and where in it an undo or a redo starts. */
export type Past = { history: State[]; at: number };

/** Which way the keys go in time: -1 for undo, 1 for redo, 0 for all others. */
export function keysOf(event: KeyboardEvent): -1 | 0 | 1 {
  const name = event.key.toLowerCase();
  if (!(event.metaKey || event.ctrlKey) || event.altKey || (name !== "z" && !(name === "y" && event.ctrlKey))) return 0;
  return name === "z" && !event.shiftKey ? -1 : 1;
}

/** For a formula that scrolls by itself. */
const SCROLLS = { display: "inline-block", "max-width": "100%", overflow: "auto hidden", "vertical-align": "middle" };

/** Takes no room and is not part of the text. Beside a formula, a caret needs some text to be in. */
const GAP = "\u200B";

/** A formula that is too wide gets smaller, but not smaller than this part of its size. What is still too wide scrolls. */
const SMALLEST = 0.5;

/**
 * Shows the formulas in a textarea. A textarea can only hold text, so a layer that can be typed into lies
 * over it, with the same text and the formulas drawn. The textarea stays where it is and always holds the
 * LaTeX, so the page around it goes on as if someone had typed that. The layer goes away with the last formula.
 */
export class Field {
  private readonly layer: HTMLElement;
  private readonly abort = new AbortController();
  private readonly resized: ResizeObserver;
  private readonly changed: MutationObserver;
  private readonly own: PropertyDescriptor | undefined;
  private readonly inner: PropertyDescriptor;
  private readonly before: [name: string, value: string, priority: string][] = [];
  private readonly ring: [name: string, value: string][];
  private readonly tabIndex: string | null;
  private readonly history: State[];
  private at: number;
  private building = false;
  private edited = { when: 0, by: 0 };
  private open = true;
  private writing = false;
  /** Whether the textarea grows with its text. One with a fixed height scrolls instead, and so does the layer. */
  private grows: boolean;
  private last: string;
  private readonly gaps = new WeakSet<Node>();
  private readonly breaks = new WeakSet<Node>();
  /** Closes the layer. The last line needs something in it to be a line. */
  private readonly end: HTMLElement;
  private left = "";
  /** Formulas in a sentence that scroll, because they are too wide even at their smallest. */
  private readonly scrolling = new WeakSet<Element>();
  /** The width that the formulas were made to fit. */
  private fitted = 0;

  constructor(private readonly area: HTMLTextAreaElement, private readonly draw: Draw, private readonly learn: (data: DataTransfer) => void, private readonly closed: (past?: Past) => void, past?: Past) {
    const view = area.ownerDocument.defaultView!;
    const style = view.getComputedStyle(area);
    this.last = area.value;
    this.history = past?.history ?? [{ value: area.value, from: area.selectionStart, to: area.selectionEnd }];
    this.at = past?.at ?? 0;
    const row = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
    this.grows = style.getPropertyValue("field-sizing") === "content" || area.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) < row * 1.8;
    this.ring = ["outline", "outline-offset", "box-shadow", "border-color"].map((name) => [name, style.getPropertyValue(name)]);
    this.tabIndex = area.getAttribute("tabindex");
    this.end = area.ownerDocument.createElement("br");

    const layer = (this.layer = area.ownerDocument.createElement("div"));
    layer.dataset.pastemath = "field";
    layer.contentEditable = "plaintext-only";
    layer.setAttribute("role", "textbox");
    layer.setAttribute("aria-multiline", "true");
    layer.setAttribute("aria-label", area.getAttribute("aria-label") ?? area.labels[0]?.textContent?.trim() ?? area.placeholder);
    layer.spellcheck = area.spellcheck;
    layer.style.cssText = "position:absolute;box-sizing:border-box;margin:0;border:0 solid transparent;outline:0;background:none;white-space:pre-wrap;overflow-wrap:break-word;overflow:hidden auto;user-select:text;-webkit-user-select:text;";

    // One more child can move the textarea, when the page's styles count children. Then the other side of it is free
    const { x, y, width } = area.getBoundingClientRect();
    const moved = () => { const now = area.getBoundingClientRect(); return now.x !== x || now.y !== y || now.width !== width; };
    const z = parseInt(style.zIndex);
    if (z) layer.style.zIndex = String(z);
    area.after(layer);
    if (moved()) {
      area.before(layer);
      layer.style.zIndex = String((z || 0) + 1);
    }

    // The page writes into the textarea without any event, to empty it after sending
    const proto = Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype, "value")!;
    this.own = Object.getOwnPropertyDescriptor(area, "value");
    this.inner = proto;
    const base = this.own ?? proto;
    Object.defineProperty(area, "value", {
      configurable: true,
      enumerable: base.enumerable,
      get: () => base.get!.call(area),
      set: (value: string) => {
        base.set!.call(area, value);
        this.follow();
      },
    });
    // The caret is in the layer. Moving the textarea's own would take it away from there in WebKit
    const caret = (which: "from" | "to") => ({ configurable: true, get: () => this.state()[which], set: (at: number) => this.select(...(which === "from" ? [at, Math.max(at, this.state().to)] : [Math.min(at, this.state().from), at]) as [number, number]) });
    Object.defineProperties(area, { selectionStart: caret("from"), selectionEnd: caret("to"), setSelectionRange: { configurable: true, value: (from: number, to: number) => this.select(Math.min(from, to), to) }, setRangeText: { configurable: true, value: (...change: Parameters<Field["setRange"]>) => this.setRange(...change) } });

    for (const name of ["-webkit-text-fill-color", "min-height", "max-height", "overflow", "outline", "outline-offset", "box-shadow", "border-color"]) this.before.push([name, area.style.getPropertyValue(name), area.style.getPropertyPriority(name)]);
    area.style.setProperty("-webkit-text-fill-color", "transparent", "important");
    area.tabIndex = -1;

    const { signal } = this.abort;
    layer.addEventListener("input", (e) => {
      // Browsers put a line break where they took the last letter away
      if ((e as InputEvent).inputType.startsWith("delete")) for (const br of layer.querySelectorAll("br")) if (br !== this.end && !this.breaks.has(br)) br.remove();
      this.typed((e as InputEvent).isComposing);
    }, { signal });
    layer.addEventListener("compositionend", () => this.typed(false), { signal });
    layer.addEventListener("beforeinput", (e) => this.beforeInput(e), { signal });
    layer.addEventListener("paste", (e) => this.paste(e), { signal });
    layer.addEventListener("copy", (e) => this.copy(e), { signal });
    layer.addEventListener("cut", (e) => this.copy(e), { signal });
    area.ownerDocument.addEventListener("selectionchange", () => this.keepCaret(this.focused), { signal });
    for (const type of ["keydown", "keypress", "keyup"] as const) layer.addEventListener(type, (e) => this.key(e), { signal });
    for (const type of ["focus", "focusin", "blur", "focusout"] as const) view.addEventListener(type, (e) => this.focusMoved(e as FocusEvent), { capture: true, signal });
    view.addEventListener("click", (e) => this.settle(e), { capture: true, signal });
    view.addEventListener("scroll", (e) => e.target !== layer && this.place(), { capture: true, passive: true, signal });
    area.form?.addEventListener("reset", () => queueMicrotask(() => this.follow()), { signal });

    this.resized = new view.ResizeObserver(() => (area.isConnected ? this.place() : this.close()));
    for (const box of [area, area.parentElement!, area.offsetParent]) if (box) this.resized.observe(box);
    this.changed = new view.MutationObserver(() => (layer.contentEditable = this.locked ? "false" : "plaintext-only"));
    for (let box: Element | null | undefined = area; box; box = box.parentElement?.closest("fieldset")) this.changed.observe(box, { attributes: true, attributeFilter: ["disabled", "readonly"] });
    this.show(this.history[this.at]!);
    if (area.ownerDocument.activeElement === area) this.focus();
  }

  /** Puts text where the selection is, as a paste does. */
  insert(text: string): void {
    const { value, from, to } = this.state();
    const { maxLength } = this.area;
    const fits = maxLength < 0 ? text : text.slice(0, Math.max(0, maxLength - value.length + to - from));
    if (fits || from !== to) this.apply({ value: value.slice(0, from) + fits + value.slice(to), from: from + fits.length, to: from + fits.length });
  }

  /** What a textarea's own setRangeText does. */
  private setRange(text: string, start?: number, end?: number, mode: SelectionMode = "preserve"): void {
    const { area } = this;
    const { value, from, to } = this.state();
    const [first, last] = [Math.min(start ?? from, value.length), Math.min(end ?? to, value.length)];
    const stop = first + text.length;
    const keep = (at: number, inside: number) => (at > last ? at + stop - last : at > first ? inside : at);
    area.value = value.slice(0, first) + text + value.slice(last);
    // By now the textarea may be on its own again
    if (mode === "preserve") area.setSelectionRange(keep(from, first), keep(to, stop));
    else area.setSelectionRange(mode === "end" ? stop : first, mode === "start" ? first : stop);
  }

  /** Takes away what is selected, or the formula or line break beside the caret. In the middle of text, that is left to the browser. */
  private erase(side: -1 | 1): boolean {
    const { value, from, to } = this.state();
    const end = from === to ? from + side * this.beside(from, side) : to;
    if (end === from) return false;
    const start = Math.min(from, end);
    // The shortest formula is $x$. Each one is a step of its own for an undo
    this.apply({ value: value.slice(0, start) + value.slice(Math.max(from, end)), from: start, to: start }, from === to && Math.abs(end - from) < 3);
    return true;
  }

  /** With `past`, an undo can bring the last formula back. */
  close(past?: Past): void {
    if (!this.open) return;
    this.open = false;
    const { area, layer } = this;
    const active = this.focused;
    const { from, to } = active ? this.state() : this.history[this.at]!;
    if (this.own) Object.defineProperty(area, "value", this.own);
    else delete (area as Partial<HTMLTextAreaElement>).value;
    for (const name of ["selectionStart", "selectionEnd", "setSelectionRange", "setRangeText"]) delete (area as unknown as Record<string, unknown>)[name];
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
  private apply(state: State, typing = false): void {
    if (this.locked) return;
    this.remember(state, typing);
    this.show(state);
    this.tell(state.value);
    this.reveal();
  }

  /** Scrolls to the caret, as a textarea does after a paste or an undo. */
  private reveal(): void {
    const { layer } = this;
    if (!this.open || !this.focused) return;
    const { to } = this.history[this.at]!;
    if (to === this.last.length) return void (layer.scrollTop = layer.scrollHeight);
    const [node, offset] = this.point(to);
    const range = layer.ownerDocument.createRange();
    if (node instanceof Text) {
      range.setStart(node, Math.max(0, offset - 1));
      range.setEnd(node, Math.min(node.length, Math.max(offset, 1)));
    } else range.selectNode(node.childNodes[offset]!);
    const [box, caret] = [layer.getBoundingClientRect(), range.getBoundingClientRect()];
    if (!caret.height) return;
    const scale = box.height / layer.offsetHeight || 1;
    if (caret.top < box.top) layer.scrollTop -= (box.top - caret.top) / scale;
    else if (caret.bottom > box.bottom) layer.scrollTop += (caret.bottom - box.bottom) / scale;
  }

  /** Makes formulas that are wider than the box smaller. */
  private fit(): void {
    const { layer } = this;
    const style = layer.ownerDocument.defaultView!.getComputedStyle(layer);
    const room = layer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const scale = layer.getBoundingClientRect().width / layer.offsetWidth || 1;
    const formulas = [...layer.querySelectorAll<HTMLElement>(":scope > [data-pastemath]")];
    for (const formula of formulas) {
      formula.style.removeProperty("font-size");
      if (this.scrolling.delete(formula)) for (const name of Object.keys(SCROLLS)) formula.style.removeProperty(name);
    }
    // All are measured before the first one changes, so that the page is laid out once
    const widths = formulas.map((f) => (f.style.display ? f.scrollWidth : Math.max(0, ...[...f.getClientRects()].map((r) => r.width / scale))));
    for (const [i, formula] of formulas.entries()) {
      const size = Math.floor((room / widths[i]!) * 100) / 100;
      if (widths[i]! <= room + 1) continue;
      formula.style.setProperty("font-size", `${Math.max(SMALLEST, size)}em`);
      if (size >= SMALLEST || formula.style.display) continue;
      this.scrolling.add(formula);
      for (const [name, value] of Object.entries(SCROLLS)) formula.style.setProperty(name, value);
    }
  }

  private get locked(): boolean {
    return this.area.matches(":disabled") || this.area.readOnly;
  }

  private remember(state: State, typing: boolean): void {
    // Letters typed one after the other are taken back together, and so are deleted ones
    const [last, now] = [this.last.length, state.value.length];
    // A letter that is still being put together replaces what there was of it
    const together = this.building || (typing && Math.sign(now - last) === this.edited.by && Date.now() - this.edited.when < 800);
    this.history.length = this.at + 1;
    if (together) this.history[this.at] = state;
    else this.at = this.history.push(state) - 1;
    this.edited = { when: typing ? Date.now() : 0, by: Math.sign(now - last) };
  }

  /** Gives the textarea the text, in the way that React and others notice. */
  private tell(value: string): void {
    const { area } = this;
    this.last = value;
    const height = area.offsetHeight;
    this.writing = true;
    this.inner.set!.call(area, value);
    this.writing = false;
    area.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
    if (!this.open) return;
    if (!this.layer.querySelector("[data-pastemath]")) return this.close({ history: this.history, at: this.at });
    this.size(height);
  }

  /** The page changed the text. */
  private follow(): void {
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
  private show({ value, from, to }: State): void {
    const doc = this.area.ownerDocument;
    // Lines end with an element. After a line break that is text, browsers put the next letter before it
    const lines = (text: string): Node[] => text.split("\n").flatMap((line, i) => {
      const br = doc.createElement("br");
      this.breaks.add(br);
      return [...(i ? [br] : []), ...(line ? [doc.createTextNode(line)] : [])];
    });
    const nodes = split(value).flatMap((part): Node | Node[] => {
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
    for (const formula of this.formulas) for (const side of ["before", "after"] as const) {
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
  private textOf(node: Node): string {
    if (node instanceof HTMLElement && node.dataset.pastemath) return node.dataset.pastemath;
    if (node.nodeName === "BR") return node === this.end ? "" : "\n";
    return this.gaps.has(node) ? node.textContent!.replace(GAP, "") : node.textContent!;
  }

  private get formulas(): Element[] {
    return [...this.layer.querySelectorAll(":scope > [data-pastemath]")];
  }

  private read(): string {
    return [...this.layer.childNodes].map((node) => this.textOf(node)).join("");
  }

  /** How many characters of the text come before a point in the layer. A formula is taken whole, so a point in it is after it, or with `start` before it. */
  private offset(node: Node, offset: number, start = false): number {
    const { layer } = this;
    if (node === layer) return [...layer.childNodes].slice(0, offset).reduce((sum, child) => sum + this.textOf(child).length, 0);
    let child = node;
    while (child.parentNode !== layer) {
      if (!child.parentNode) return this.last.length;
      child = child.parentNode;
    }
    const from = this.offset(layer, [...layer.childNodes].indexOf(child as ChildNode));
    if (child !== node || !(node instanceof Text)) return from + (start ? 0 : this.textOf(child).length);
    const before = node.data.slice(0, offset);
    return from + (this.gaps.has(node) ? before.replace(GAP, "") : before).length;
  }

  private state(focused = this.focused): State {
    const now = this.area.ownerDocument.getSelection();
    const value = this.read();
    if (!focused || !now?.rangeCount || !this.layer.contains(now.anchorNode) || !this.layer.contains(now.focusNode)) return { ...this.history[this.at]!, value };
    const range = now.getRangeAt(0);
    return { value, from: this.offset(range.startContainer, range.startOffset, !range.collapsed), to: this.offset(range.endContainer, range.endOffset) };
  }

  private point(offset: number): [Node, number] {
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
  private select(from: number, to: number): void {
    Object.assign(this.history[this.at]!, { from: Math.min(from, to), to: Math.max(from, to) });
    if (this.focused) this.area.ownerDocument.getSelection()!.setBaseAndExtent(...this.point(from), ...this.point(to));
  }

  /** After a click in a formula, the caret goes to the side that is nearer. After a double click, the formula is selected. */
  private settle(event: MouseEvent): void {
    const now = this.area.ownerDocument.getSelection();
    const hit = this.formulas.find((f) => f.contains(now?.anchorNode ?? null) || f.contains(now?.focusNode ?? null));
    if (!hit) return;
    const { from, to } = this.state(true);
    const { left, width } = hit.getBoundingClientRect();
    const at = now!.isCollapsed && event.clientX < left + width / 2 ? to - this.textOf(hit).length : to;
    this.select(now!.isCollapsed ? at : from, at);
    if (!this.focused) this.focus();
  }

  private get focused(): boolean {
    return this.layer.contains(this.area.ownerDocument.activeElement);
  }

  private focus(): void {
    const { from, to } = this.history[this.at]!;
    this.layer.focus({ preventScroll: true });
    this.select(from, to);
  }

  /** How long the formula, the line break or the lonely letter right beside a place in the text is. Zero when there is more text. */
  private beside(offset: number, side: -1 | 1): number {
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
  private typed(composing: boolean): void {
    const { area, layer } = this;
    const state = this.state();
    const over = area.maxLength >= 0 && state.value.length > area.maxLength && state.value.length > this.last.length;
    if (over) return composing ? undefined : this.show(this.history[this.at]!);
    const news = state.value !== this.last;
    if (news) this.remember(state, true);
    // Started and given up again: nothing to take back
    if (this.building && !composing && this.history[this.at - 1]?.value === state.value) this.history.length = this.at--;
    this.building = composing;
    // Browsers leave things behind, or take the text beside a formula away. Letters that are still being put together stay as they are
    const tidy = layer.lastChild === this.end && [...layer.childNodes].every((n) => (this.gaps.has(n) ? n.textContent === GAP : n instanceof Text || n === this.end || this.breaks.has(n) || (n as HTMLElement).dataset.pastemath)) && this.formulas.every((f) => f.previousSibling instanceof Text && f.nextSibling instanceof Text);
    if (!tidy && !composing) this.show(state);
    if (news) this.tell(state.value);
  }

  /** What browsers do in different ways, or wrong beside a formula, is done here. The rest is theirs, so that spelling and other keyboards work. */
  private beforeInput(event: InputEvent): void {
    const { inputType: type } = event;
    event.stopPropagation();
    // The page may not want it
    if (!this.area.dispatchEvent(new InputEvent("beforeinput", event)) || !this.open) return event.preventDefault();
    const { from, to } = this.state();
    if (event.isComposing) return;
    if (type === "insertParagraph" || type === "insertLineBreak") this.insert("\n");
    else if (type === "historyUndo" || type === "historyRedo") this.step(type === "historyUndo" ? -1 : 1);
    else if (type === "insertText" && event.data && from !== to) this.insert(event.data);
    else if (!(type === "deleteContentBackward" && this.erase(-1)) && !(type === "deleteContentForward" && this.erase(1))) return;
    event.preventDefault();
  }

  step(by: number): void {
    const state = this.history[this.at + by];
    if (!state || this.locked) return;
    this.at += by;
    this.edited.when = 0;
    this.show(state);
    this.tell(state.value);
    this.reveal();
  }

  private paste(event: ClipboardEvent): void {
    event.stopPropagation();
    if (!event.clipboardData) return;
    // Pictures and files are for the page
    const copy = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: event.clipboardData });
    if (!this.area.dispatchEvent(copy)) return event.preventDefault();
    event.preventDefault();
    this.learn(event.clipboardData);
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/gu, "\n");
    if (text) this.insert(text);
  }

  /** Copies the LaTeX of what is selected, together with how it looks. */
  private copy(event: ClipboardEvent): void {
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
  private key(event: KeyboardEvent): void {
    event.stopPropagation();
    const copy = new KeyboardEvent(event.type, event);
    for (const name of ["keyCode", "which", "charCode"] as const) if (copy[name] !== event[name]) Object.defineProperty(copy, name, { value: event[name] });
    // Cancelled from the start, because WebKit does what a key does also for a copy of it, and goes back a page on Backspace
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
      // On an empty line browsers may find nothing to delete, and then say nothing
      if (this.erase(name === "delete" ? 1 : -1)) event.preventDefault();
    } else if (name === "arrowleft" || name === "arrowright") {
      // One press for a formula, and none for the gap beside it
      const now = this.area.ownerDocument.getSelection()!;
      const [anchor, head] = [this.offset(now.anchorNode!, now.anchorOffset), this.offset(now.focusNode!, now.focusOffset)];
      const side = (name === "arrowright") === (this.layer.style.direction !== "rtl") ? 1 : -1;
      const beside = event.shiftKey || anchor === head ? this.beside(head, side) : 0;
      if (!beside) return;
      event.preventDefault();
      const to = head + side * beside;
      this.select(event.shiftKey ? anchor : to, to);
    }
  }

  /** A textarea keeps its caret when the focus goes. Chrome still has it by then, and WebKit doesn't, so it is also kept when it moves. */
  private keepCaret(focused: boolean): void {
    const { from, to } = this.state(focused);
    Object.assign(this.history[this.at]!, { from, to });
  }

  /** For the page, the focus never leaves the textarea while it is in the layer. */
  private focusMoved(event: FocusEvent): void {
    const { area, layer } = this;
    const { target, relatedTarget: other, type } = event;
    if (target !== area && target !== layer) return;
    if ((target === area && other === layer) || (target === layer && other === area)) event.stopImmediatePropagation();
    const [here, away] = [type === "focus", type === "blur"];
    if (target === area) {
      // Something in the page put the focus on the textarea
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
  private size(height?: number): void {
    const { area, layer } = this;
    for (const name of ["min-height", "max-height", "overflow"]) area.style.removeProperty(name);
    const own = area.offsetHeight;
    if (height !== undefined && own !== height) this.grows = true;
    const style = area.ownerDocument.defaultView!.getComputedStyle(area);
    const border = area.offsetHeight - area.clientHeight;
    const outside = style.boxSizing === "border-box" ? 0 : border + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const limit = (value: string, none: number) => (value.endsWith("px") ? parseFloat(value) + outside : none);
    // A page that sets the height itself, and stops at some point, has said how high it may get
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
  private place(): void {
    const { area, layer } = this;
    if (!this.open) return;
    const style = area.ownerDocument.defaultView!.getComputedStyle(area);
    for (const name of SHARED) {
      const value = style.getPropertyValue(name);
      if (layer.style.getPropertyValue(name) !== value) layer.style.setProperty(name, value);
    }
    const now = { left: parseFloat(layer.style.left) || 0, top: parseFloat(layer.style.top) || 0 };
    Object.assign(layer.style, { width: `${area.offsetWidth}px`, height: `${area.offsetHeight}px`, left: `${now.left}px`, top: `${now.top}px` });
    const [to, is] = [area.getBoundingClientRect(), layer.getBoundingClientRect()];
    const scale = to.width / area.offsetWidth || 1;
    for (const side of ["left", "top"] as const) if (Math.abs(to[side] - is[side]) > 0.01) layer.style[side] = `${now[side] + (to[side] - is[side]) / scale}px`;
    if (layer.offsetWidth === this.fitted) return;
    this.fitted = layer.offsetWidth;
    this.fit();
  }
}
