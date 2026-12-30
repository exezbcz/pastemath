import { buildHighlightSilhouette } from "textglide";
import { isRead, SKIPPED, takenBy } from "./copy";
import { clip, FORMULA, texOf, visiblePart } from "./formula";

type Box = { left: number; top: number; right: number; bottom: number };

const cut = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
const join = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });
const isEmpty = (box: Box): boolean => box.right <= box.left || box.bottom <= box.top;
/** Whether two boxes stand side by side: the middle of one is within the height of the other. */
const inLine = (a: Box, b: Box): boolean => [[a, b], [b, a]].some(([one, two]) => { const middle = (one!.top + one!.bottom) / 2; return middle > two!.top && middle < two!.bottom; });

/** Columns cut what is higher than they are into pieces, an outline too. */
const hasColumns = (style: CSSStyleDeclaration): boolean => style.columnCount !== "auto" || style.columnWidth !== "auto";

/** Whether an element shows nothing outside of itself. Long pages often do that to every part, with `content-visibility`. */
const cutsOff = (style: CSSStyleDeclaration): boolean =>
  hasColumns(style) ||
  style.overflowX !== "visible" || style.overflowY !== "visible" || style.clipPath !== "none" || /paint|strict|content/u.test(style.contain) || (style.contentVisibility || "visible") !== "visible";

const isPlace = (style: CSSStyleDeclaration): boolean =>
  style.position !== "static" ||
  [style.transform, style.translate, style.rotate, style.scale, style.perspective, style.filter, style.backdropFilter].some((value) => value && value !== "none") ||
  /paint|layout|strict|content/u.test(style.contain) || (style.contentVisibility || "visible") !== "visible";

/** What an element with `position: absolute` in `host` is placed by. Only from there up can anything cut it off. */
function placedBy(host: Element): Element {
  for (let at: Element | null = host; at; at = at.parentElement) if (isPlace(getComputedStyle(at))) return at;
  return host.ownerDocument.documentElement;
}

/** One box for every line of a formula. KaTeX makes a box for each part that a line may end after. */
function linesOf(formula: Element): Box[] {
  const lines: Box[] = [];
  for (const part of formula.querySelectorAll(".katex-html .base")) {
    const box = part.getBoundingClientRect();
    const last = lines.at(-1);
    if (last && inLine(last, box)) lines[lines.length - 1] = join(last, box);
    else lines.push(box);
  }
  // The number of an equation stands far off to the side
  for (const number of formula.querySelectorAll(".katex-html > .tag")) lines.push(number.getBoundingClientRect());
  return lines.length ? lines : [visiblePart(formula).getBoundingClientRect()];
}

/** Makes what stands in a line equally high, so that a power puts no step into the outline. What is a lot higher, like a fraction, stays so. */
function level(boxes: Box[], em: number): Box[] {
  const lines: { box: Box; parts: Box[] }[] = [];
  for (const part of boxes) {
    const line = lines.at(-1);
    if (!line || !inLine(line.box, part)) lines.push({ box: part, parts: [part] });
    else {
      line.parts.push(part);
      const near = (a: number, b: number) => Math.abs(a - b) < em / 2;
      // The first part can be the high one
      const base = near(line.box.top, part.top) && near(line.box.bottom, part.bottom) ? join(line.box, part) : part.bottom - part.top < line.box.bottom - line.box.top ? part : line.box;
      line.box = base;
    }
  }
  return lines.flatMap(({ box: { top, bottom }, parts }) => parts.map((part) => join(part, { ...part, top, bottom })));
}

const STYLES = `
:root::selection, :root :not(input, textarea)::selection { background: transparent !important; color: currentcolor !important; }
@media print { [data-pastemath-outline] { display: none !important; } }`;

/**
 * Draws one outline, the one of textglide, around a selection in text with formulas, in place of the browser's box
 * around every single letter. A formula is in it as a whole, because it also copies as a whole. The outline lies in
 * one of the formulas, so it moves with the text, and nothing is added to the page's own elements.
 */
export class Outline {
  private readonly svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly path = this.svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
  /** Not to be seen. It tells where the outline's corner is and how much the page is scaled there. */
  private readonly ruler = this.svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "rect"));
  private readonly styles = new CSSStyleSheet();

  constructor() {
    this.styles.replaceSync(STYLES);
    this.svg.dataset.pastemathOutline = "";
    this.svg.setAttribute("aria-hidden", "true");
    // KaTeX and many pages have styles for every svg
    this.svg.style.cssText = "position:absolute;display:block;left:0;top:0;width:1px;height:1px;min-width:0;max-width:none;margin:0;overflow:visible;pointer-events:none;fill:var(--textglide-color,#1683d8);stroke:var(--textglide-color,#1683d8)";
    this.ruler.setAttribute("width", "100");
    this.ruler.setAttribute("height", "200");
    this.ruler.style.cssText = "visibility:hidden;stroke:none";
    this.path.style.cssText = "fill:inherit;stroke:inherit;stroke-width:1.5px;stroke-linejoin:round";
  }

  /** Follows the selection until `signal` says stop. */
  watch(signal: AbortSignal): void {
    // iPhones draw their colour where no style reaches it, so there it stays the only one
    if (CSS.supports("-webkit-touch-callout", "none")) return;
    let frame = 0;
    let around: Element | null = null;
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
    // The page may move the formula that the outline lies in, or put a new one in its place
    const changed = new MutationObserver((changes) => {
      const isOwn = ({ target, addedNodes, removedNodes }: MutationRecord) => this.svg.contains(target) || (addedNodes.length + removedNodes.length === 1 && (addedNodes[0] ?? removedNodes[0]) === this.svg);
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
  show(range: Range | null): Element | null {
    const area = range && !matchMedia("(forced-colors: active)").matches ? this.draw(range) : null;
    const sheets = document.adoptedStyleSheets;
    if (area && !sheets.includes(this.styles)) document.adoptedStyleSheets = [...sheets, this.styles];
    if (!area && sheets.includes(this.styles)) document.adoptedStyleSheets = sheets.filter((sheet) => sheet !== this.styles);
    if (!area) this.svg.remove();
    return area;
  }

  private draw(range: Range): Element | null {
    const { top, takes } = takenBy(range);
    // From the first letter on in a paragraph with a formula, so the look doesn't change in the middle of a drag
    let area = top;
    while (area && /^(inline|contents)/u.test(getComputedStyle(area).display) && area.parentElement) area = area.parentElement;
    if (!top || !area || top.closest("[data-pastemath=off]") || ((top as HTMLElement).isContentEditable && !top.closest("[data-pastemath=field]"))) return null;

    // What is far away is drawn when it comes near
    const { innerHeight: height } = window;
    const near: Box = { left: -Infinity, top: -height, right: Infinity, bottom: 2 * height };
    const host = this.hostIn(area, takes, near);
    if (!host) return null;
    const place = placedBy(host);

    const boxes: Box[] = [];
    const add = (box: Box, within: Box) => {
      const seen = cut(box, within);
      if (!isEmpty(seen)) boxes.push(seen);
    };
    /** Where the outline is not cut off together with the text, it has to end where the text does. */
    const inside = (node: Element, style: CSSStyleDeclaration, within: Box) => (cutsOff(style) && !node.contains(place) ? cut(within, node.getBoundingClientRect()) : within);
    const visit = (node: Node, within: Box): void => {
      if (!range.intersectsNode(node)) return;
      if (node instanceof Text) {
        for (const box of clip(range, node).getClientRects()) add(box, within);
        return;
      }
      if (!(node instanceof Element) || node.matches(SKIPPED)) return;
      const box = node.getBoundingClientRect();
      if (box.height && (box.bottom < near.top || box.top > near.bottom)) return;
      const style = getComputedStyle(node);
      if (!isRead(node, style)) return;
      if (node.matches(FORMULA)) {
        const here = inside(node, style, within);
        if (takes(node)) for (const line of linesOf(node)) add(line, here);
      } else if (node.matches("img, video, canvas")) add(box, within);
      else for (const child of node.childNodes) visit(child, inside(node, style, within));
    };
    let within = near;
    for (let at: Element | null = top; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (hasColumns(style)) return null;
      within = inside(at, style, within);
    }
    for (const child of top.childNodes) visit(child, within);
    if (!boxes.length) return null;

    if (this.svg.parentNode !== host) host.append(this.svg);
    const { left, top: up, width, height: tall } = this.ruler.getBoundingClientRect();
    const zoom = width / 100;
    // Boxes on the screen say nothing about text that is turned or stretched
    if (!zoom || Math.abs(tall / width - 2) > 0.02) return null;
    const style = getComputedStyle(host.parentElement!);
    const em = parseFloat(style.fontSize);
    // In the page's own pixels, counted from a corner with some room for the rounding
    const lines = level(boxes, em * zoom);
    const all = lines.reduce(join);
    const [x, y] = [all.left - em * zoom, all.top - em * zoom];
    const size = { width: (all.right - x) / zoom + em, height: (all.bottom - y) / zoom + em, lineEm: em };
    const part = (box: Box) => ({ x: (box.left - x) / zoom / size.width, y: (box.top - y) / zoom / size.height, width: (box.right - box.left) / zoom / size.width, height: (box.bottom - box.top) / zoom / size.height });
    const { path } = buildHighlightSilhouette(lines.map(part), size, this.beside(range).map(part));
    this.path.setAttribute("d", path);
    this.path.setAttribute("transform", `translate(${(x - left) / zoom} ${(y - up) / zoom})`);
    // The letters keep their colour, black or white. On a dark page it takes more of the blue to be seen
    const dark = isLight(style.color);
    this.svg.style.opacity = `var(--textglide-opacity,${dark ? 0.4 : 0.14})`;
    this.svg.style.mixBlendMode = dark ? "screen" : "multiply";
    return area;
  }

  /**
   * The formula that the outline can lie in. It has to be seen, and nothing between it and the paragraph may cut it off.
   * One that is selected and near is best. Without any formula that has its LaTeX, the page's math isn't ours.
   */
  private hostIn(area: Element, takes: (formula: Element) => boolean, near: Box): Element | null {
    let host: Element | null = null;
    let best = 0;
    let ours = false;
    for (const formula of area.querySelectorAll(FORMULA)) {
      if (formula.parentElement!.closest(FORMULA)) continue;
      const box = formula.getBoundingClientRect();
      const to = formula.closest("[data-pastemath]") ?? formula;
      ours ||= to !== formula || texOf(formula) !== undefined;
      const rank = 1 + (isEmpty(cut(box, near)) ? 0 : 2) + (takes(formula) ? 1 : 0);
      if (rank <= best || isEmpty(box) || to.localName === "math" || !(to.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true)) continue;
      let free = true;
      for (let at: Element | null = placedBy(to); at && at !== area && area.contains(at); at = at.parentElement) free &&= !cutsOff(getComputedStyle(at));
      if (free) [host, best] = [to, rank];
      if (best === 4 && ours) break;
    }
    return ours ? host : null;
  }

  /** The letters right before and after the selection. The outline leaves them their half of the space. */
  private beside(range: Range): Box[] {
    const { startContainer: first, startOffset: from, endContainer: last, endOffset: to } = range;
    const rest = document.createRange();
    const boxes: Box[] = [];
    for (const [node, a, z] of [[first, 0, from], [last, to, Infinity]] as const) {
      if (!(node instanceof Text) || node.parentElement!.closest(FORMULA)) continue;
      rest.setStart(node, a);
      rest.setEnd(node, Math.min(z, node.length));
      boxes.push(...rest.getClientRects());
    }
    return boxes;
  }
}

const shades = new Map<string, boolean>();
/** Whether a colour, in any way that CSS can write it, is a light one. */
function isLight(color: string): boolean {
  let light = shades.get(color);
  if (light === undefined) {
    const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d")!;
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    shades.set(color, (light = r! * 0.3 + g! * 0.59 + b! * 0.11 > 140));
  }
  return light;
}
