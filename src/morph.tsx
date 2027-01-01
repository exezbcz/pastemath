import { useEffect, useRef } from "react";
import { codeOf, Formula, type Name } from "@/chat";
import "./backgrounds.css";

const names: Name[] = ["quote", "basel", "euler", "integral", "bayes", "taylor", "roots"];
/** What a command of LaTeX looks like when it is drawn. A fraction becomes its line, a root its sign. */
const SIGNS: Record<string, string> = { "\\to": "→", "\\infty": "∞", "\\int": "∫", "\\sum": "∑", "\\pi": "π", "\\mid": "∣", "\\pm": "±", "\\frac": "line", "\\sqrt": "root", "'": "′", "-": "−" };

/** A letter, or the line of a fraction, or the sign of a root, and where it stands. From the middle of its formula. */
type Mark = { sign: string; x: number; y: number; w: number; size: number; font: string; h?: number; path?: Path2D };
/** One thing on its way: what it is in the code, what it becomes, or only one of them. */
type Pair = { code?: Mark; math?: Mark; late: number };

const pen = () => document.createElement("canvas").getContext("2d")!;

/** Where the letters of some text stand, as the browser lays them out. */
function marks(node: Text, parts: RegExp, zero: { x: number; y: number }, ctx: CanvasRenderingContext2D): Mark[] {
  const style = getComputedStyle(node.parentElement!), size = parseFloat(style.fontSize), font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`, range = document.createRange();
  ctx.font = font;
  const up = ctx.measureText("x").fontBoundingBoxAscent;
  return [...node.data.matchAll(parts)].map((part) => {
    range.setStart(node, part.index);
    range.setEnd(node, part.index + part[0].length);
    const box = range.getBoundingClientRect();
    return { sign: part[0], x: box.left - zero.x, y: box.top - zero.y + up, w: box.width, size, font };
  });
}

/** Reads a formula and its code from the page and finds out which letter becomes which. */
function pairs(code: HTMLElement, math: HTMLElement): Pair[] {
  const ctx = pen(), html = math.querySelector(".katex-html")!, middle = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const from = marks(code.firstChild as Text, /\\(?!lim)[a-z]+|\\[()]|[^\s]/giu, middle(code.getBoundingClientRect()), ctx);
  const to: Mark[] = [], zero = middle(html.getBoundingClientRect());
  const walk = (node: Node) => {
    if (node instanceof Text) return void to.push(...marks(node, /[^\s\u200b]/gu, zero, ctx));
    if (!(node instanceof Element)) return;
    const box = node.getBoundingClientRect(), at = { x: box.left - zero.x, y: box.top - zero.y, w: box.width, size: 0, font: "" };
    if (node.matches(".frac-line")) return void to.push({ ...at, sign: "line", y: at.y + box.height, h: Math.max(1, parseFloat(getComputedStyle(node).borderBottomWidth)) });
    if (node.matches(".hide-tail")) return void to.push({ ...at, sign: "root", h: box.height, path: new Path2D(node.querySelector("path")!.getAttribute("d")!) });
    // KaTeX writes what is below the line of a fraction first, and LaTeX what is above it
    const inside = [...node.childNodes];
    for (const child of node.matches(".vlist") && node.querySelector(":scope > span > .frac-line") ? inside.reverse() : inside) walk(child);
  };
  walk(html);
  const all: Pair[] = from.map((mark) => {
    const i = /[{}_^]|\\[()]/u.test(mark.sign) ? -1 : to.findIndex((m) => m.sign === (SIGNS[mark.sign] ?? mark.sign));
    return { code: mark, math: i < 0 ? undefined : to.splice(i, 1)[0], late: 0 };
  });
  all.push(...to.map((math) => ({ math, late: 0 })));
  // From left to right, one after the other
  const left = Math.min(...from.map((m) => m.x)), width = -2 * left;
  for (const pair of all) pair.late = Math.min(1, Math.max(0, ((pair.code ?? pair.math)!.x - left) / width));
  return all;
}

const clamp = (v: number) => Math.min(1, Math.max(0, v)), soft = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Rows of formulas on their way to the right. On the left they are code, and on the right every letter has found its place. */
const ROWS = [{ y: 0.15, speed: 15, start: 0 }, { y: 0.39, speed: 11, start: 330 }, { y: 0.63, speed: 17, start: 130 }, { y: 0.87, speed: 12, start: 470 }], GAP = 640;

export function Morph() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = root.current!.querySelector("canvas")!, ctx = canvas.getContext("2d")!, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let all: Pair[][] = [], width = 0, height = 0, frame = 0, seconds = 0, before = 0, seen = true;
    const mark = (m: Mark, x: number, y: number, scale: number, alpha: number) => {
      // Behind the words of the hero it is almost gone
      const light = alpha * mix(0.05, 1, soft((Math.abs(x + (m.w * scale) / 2 - width / 2) - 225) / 130)) * (width < 1024 ? 0.45 : 1);
      if (light < 0.004) return;
      ctx.globalAlpha = light;
      if (m.sign === "line") return ctx.fillRect(x, y - m.h!, m.w * scale, m.h!);
      ctx.save();
      ctx.translate(x, y);
      if (m.path) {
        ctx.scale(scale, scale);
        ctx.beginPath();
        ctx.rect(0, 0, m.w, m.h!);
        ctx.clip();
        ctx.scale(m.h! / 1080, m.h! / 1080);
        ctx.fill(m.path);
      } else {
        ctx.scale(scale, scale);
        ctx.font = m.font;
        ctx.fillText(m.sign, 0, 0);
      }
      ctx.restore();
    };
    const draw = () => {
      const by = Math.min(2, devicePixelRatio);
      ctx.setTransform(by, 0, 0, by, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const count = Math.ceil((width + 700) / GAP) + 1, round = count * GAP;
      ROWS.forEach((row, r) => {
        for (let i = 0; i < count; i++) {
          const cx = ((i * GAP + row.start + seconds * row.speed) % round) - 350, cy = row.y * height;
          if (cx > width + 350) continue;
          const way = clamp((cx - width * 0.16) / (width * 0.6));
          for (const { code, math, late } of all[(r * 2 + i) % all.length]!) {
            const t = soft((way - late * 0.45) / 0.55);
            if (code && math) {
              const x = mix(code.x, math.x, t), y = mix(code.y, math.y, t) - Math.sin(t * Math.PI) * 9, turn = soft((t - 0.25) / 0.5);
              const grow = math.size ? mix(code.size, math.size, t) : 0;
              mark(code, cx + x, cy + y, grow ? grow / code.size : mix(1, 0.6, t), 0.2 * (1 - turn));
              mark(math, cx + x, cy + y, grow ? grow / math.size : mix(0.2, 1, t), 0.34 * turn);
            } else if (code) mark(code, cx + code.x, cy + code.y + t * 6, 1, 0.2 * (1 - soft(t / 0.6)));
            else if (math) mark(math, cx + math.x, cy + math.y, 1, 0.34 * soft((t - 0.5) / 0.5));
          }
        }
      });
    };
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      // It is slow, so 30 pictures a second are enough
      if (now - before < 30) return;
      if (before) seconds += Math.min(0.1, (now - before) / 1000);
      before = now;
      draw();
    };
    const run = () => { cancelAnimationFrame(frame); before = 0; if (!all.length || !width) return; if (still) draw(); else if (seen) frame = requestAnimationFrame(step); };
    const size = new ResizeObserver(([e]) => {
      ({ width, height } = e!.contentRect);
      const by = Math.min(2, devicePixelRatio);
      canvas.width = Math.round(width * by);
      canvas.height = Math.round(height * by);
      run();
    });
    const watch = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; run(); });
    let gone = false;
    void document.fonts.ready.then(() => {
      if (gone) return;
      const both = [...root.current!.querySelectorAll<HTMLElement>(".measure > *")];
      all = names.map((_, i) => pairs(both[i * 2]!, both[i * 2 + 1]!));
      size.observe(root.current!);
      watch.observe(root.current!);
    });
    return () => { gone = true; cancelAnimationFrame(frame); size.disconnect(); watch.disconnect(); };
  }, []);
  return (
    <div ref={root} className="back back-morph" aria-hidden="true">
      <div className="measure">{names.map((name) => [<span key={name}>{codeOf(name)}</span>, <Formula key={`${name}-math`} name={name} />])}</div>
      <canvas />
    </div>
  );
}
