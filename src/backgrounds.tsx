import { useEffect, useRef } from "react";
import { Formula } from "@/chat";
import "./backgrounds.css";

/** Browsers differ in the last digits, and the page is drawn once before it gets to one. */
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Moves some numbers softly and draws them. First they go to each of `stops` by themselves, so people see that it moves, and rest at the last one.
 * After that the mouse says where: `aim` gets its place, in pixels from the middle of the page and from the top of the background, and the width of the page.
 */
function useMove(draw: (root: HTMLElement, now: number[]) => void, from: number[], stops: number[][], aim: (x: number, y: number, width: number) => number[]) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches, now = [...from];
    let to = from, pull = 0.045, frame = 0;
    const step = () => {
      now.forEach((n, i) => (now[i] = Math.abs(to[i]! - n) < 0.002 * (1 + Math.abs(to[i]!)) ? to[i]! : n + (to[i]! - n) * pull));
      draw(root.current!, now);
      frame = now.every((n, i) => n === to[i]) ? 0 : requestAnimationFrame(step);
    };
    const go = (next: number[]) => { to = next; if (still) pull = 1; frame ||= requestAnimationFrame(step); };
    const timers = still ? [setTimeout(() => go(stops.at(-1)!))] : stops.map((stop, i) => setTimeout(() => go(stop), 700 + i * 2900));
    const follow = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !(e.target instanceof Element) || !e.target.closest("#top") || e.target.closest("#try, a, button")) return;
      const box = root.current!.getBoundingClientRect();
      timers.forEach(clearTimeout);
      pull = still ? 1 : 0.16;
      go(aim(e.clientX - box.left - box.width / 2, e.clientY - box.top, box.width));
    };
    addEventListener("pointermove", follow, { passive: true });
    return () => { removeEventListener("pointermove", follow); timers.forEach(clearTimeout); cancelAnimationFrame(frame); };
  }, []);
  return root;
}

const set = (root: HTMLElement, id: string, all: Record<string, number | string>) => { const e = root.querySelector(`[data-id=${id}]`)!; for (const [k, v] of Object.entries(all)) e.setAttribute(k, String(v)); };
const between = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/* The formula of the demo as a picture: the line through two points of a curve. The mouse moves h, and at zero the line is the derivative. */

/** In pixels from the middle of the page and up from the chats. The point x stands still. */
const X = 330, curve = (x: number) => round(-58 * Math.exp((x - X) / 185));
const CURVE = Array.from({ length: 101 }, (_, i) => -1400 + i * 22.5).map((x, i) => `${i ? "L" : "M"}${x} ${curve(x)}`).join("");

function drawGraph(root: HTMLElement, [h = 0]: number[]) {
  const a = curve(X), b = curve(X + h), slope = Math.abs(h) < 0.5 ? a / 185 : (b - a) / h;
  set(root, "line", { x1: -1600, x2: 1600, y1: a - slope * (X + 1600), y2: a + slope * (1600 - X) });
  set(root, "far", { cx: X + h, cy: b });
  set(root, "legs", { d: `M${X} ${a}H${X + h}V${b}`, opacity: Math.min(1, Math.abs(h) / 60) });
  set(root, "h", { x: X + h / 2, y: a + (h < 0 ? -10 : 22), opacity: between((Math.abs(h) - 24) / 40, 0, 1) });
  set(root, "rise", { x: X + h + 12, y: (a + b) / 2 + 5, opacity: between((h - 90) / 50, 0, 1) });
}

export function Graph() {
  const root = useMove(drawGraph, [300], [[0], [210]], (x) => [between(x - X, -220, 330)]);
  const a = curve(X), b = curve(X + 300), slope = (b - a) / 300;
  return (
    <div ref={root} className="back back-graph" aria-hidden="true">
      <svg width="1" height="1">
        <path className="line" d={CURVE} />
        <line data-id="line" className="blue" x1={-1600} x2={1600} y1={round(a - slope * (X + 1600))} y2={round(a + slope * (1600 - X))} />
        <path data-id="legs" className="dashed" d={`M${X} ${a}H${X + 300}V${b}`} />
        <circle className="dot" cx={X} cy={a} r="5" />
        <circle data-id="far" className="dot" cx={X + 300} cy={b} r="5" />
        <text data-id="h" x={X + 150} y={a + 22} textAnchor="middle">h</text>
        <text data-id="rise" x={X + 312} y={round((a + b) / 2 + 5)}>f<tspan className="up">(</tspan>x<tspan className="up">+</tspan>h<tspan className="up">) − </tspan>f<tspan className="up">(</tspan>x<tspan className="up">)</tspan></text>
      </svg>
    </div>
  );
}

/* A blackboard: the definition of a limit on the left, the derivative on the right. It is written once. */

export const Board = () => (
  <div className="back back-board" aria-hidden="true">
    <svg width="0" height="0" className="absolute">
      <filter id="chalk" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="4" result="grain" />
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="2.6" result="rough" />
        <feColorMatrix in="grain" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 -5 0 0 3.35" result="gaps" />
        <feComposite in="rough" in2="gaps" operator="in" />
      </filter>
    </svg>
    <div className="wipe" />
    <div className="chalk chalk-left">
      {(["board1", "board2", "board3", "board4"] as const).map((name) => <Formula key={name} name={name} />)}
    </div>
    <svg className="chalk chalk-right" viewBox="0 0 300 260">
      <path d="M34 8C33 90 35 170 33 246M14 228C100 226 200 229 292 227M29 16 34 7 40 17M284 221 293 227 284 234" />
      <path className="strong" d="M44 214C110 210 168 186 206 130C226 100 240 62 250 22" />
      <path d="M150 226V172M222 226V104" strokeDasharray="5 7" />
      <path className="chalk-blue" d="M70 246 262 64" />
      <circle cx="150" cy="171" r="4" /><circle cx="221" cy="103" r="4" />
      <text x="144" y="250">x</text><text x="206" y="250">x+h</text><text x="256" y="34">f</text>
    </svg>
  </div>
);

/* Squared paper with the circle that draws the sine. The mouse turns it. */

const CELL = 28, CX = -19 * CELL, CY = 8 + 6 * CELL, R = 3 * CELL, WAVE = 12 * CELL;
const wave = (turn: number) => Array.from({ length: 90 }, (_, i) => `${i ? "L" : "M"}${WAVE + i * 8} ${round(CY - R * Math.sin(turn - (i * 8) / 44))}`).join("");

function drawPaper(root: HTMLElement, [turn = 0]: number[]) {
  const x = round(CX + R * Math.cos(turn)), y = round(CY - R * Math.sin(turn));
  set(root, "hand", { d: `M${CX} ${CY}L${x} ${y}` });
  set(root, "level", { d: `M${x} ${y}H${WAVE}` });
  set(root, "round", { cx: x, cy: y });
  set(root, "pen", { cy: y });
  set(root, "wave", { d: wave(turn) });
}

export function Paper() {
  const root = useMove(drawPaper, [0.9], [[0.9 + Math.PI * 2]], (x, _, width) => [(x / width + 0.5) * Math.PI * 4]);
  const x = round(CX + R * Math.cos(0.9)), y = round(CY - R * Math.sin(0.9));
  return (
    <div ref={root} className="back back-paper" aria-hidden="true">
      <svg width="1" height="1">
        <path className="line thin" d={`M${CX - R - CELL} ${CY}H${CX + R + CELL}M${CX} ${CY - R - CELL}V${CY + R + CELL}M${WAVE} ${CY}H1100`} />
        <circle className="line" cx={CX} cy={CY} r={R} />
        <path data-id="wave" className="blue" d={wave(0.9)} />
        <path data-id="level" className="dashed" d={`M${x} ${y}H${WAVE}`} />
        <path data-id="hand" className="line" d={`M${CX} ${CY}L${x} ${y}`} />
        <circle data-id="round" className="dot" cx={x} cy={y} r="5" />
        <circle data-id="pen" className="dot" cx={WAVE} cy={y} r="5" />
      </svg>
      <div className="clear" />
    </div>
  );
}

/* The area under a curve, in bars. The blue is what they get wrong, and the mouse makes them thinner until it is gone. */

const H = 372, parabola = (x: number) => H - 336 * ((x - 500) / 500) ** 2;
const UNDER = `M0 ${H}${Array.from({ length: 81 }, (_, i) => `L${i * 12.5} ${round(parabola(i * 12.5))}`).join("")}L1000 ${H}Z`;
const bars = (n: number) => {
  const count = 2 * Math.round(n / 2), w = 1000 / count;
  return Array.from({ length: count }, (_, i) => `M${round(i * w)} ${H}V${round(Math.min(parabola(i * w), parabola((i + 1) * w)))}H${round((i + 1) * w)}V${H}`).join("");
};

export function Bars() {
  const root = useMove((root, [n = 0]) => { const d = bars(n); set(root, "over", { d }); set(root, "bars", { d }); }, [10], [[90], [24]], (x, _, width) => [6 + 114 * (x / width + 0.5) ** 1.6]);
  return (
    <div ref={root} className="back back-bars" aria-hidden="true">
      <svg viewBox={`0 0 1000 ${H}`} preserveAspectRatio="none">
        <path data-id="over" className="over" d={bars(10)} />
        <path className="under" d={UNDER} /><path className="under grey" d={UNDER} />
        <path data-id="bars" className="bars" d={bars(10)} />
        <path className="line" d={UNDER.replace(/^M0 \d+L/u, "M").replace(/L1000 \d+Z$/u, "")} />
      </svg>
    </div>
  );
}
