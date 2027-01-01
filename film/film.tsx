import type { CSSProperties } from "react";
import { Chat, type Moment } from "./chat";
import { film, mix, Real, seg, Side } from "./stage";

/*
 * Someone selects a formula in an answer, asks about it, and pastes it into the message box. Every picture is a function of t, in seconds.
 * The page is made to look like chatgpt.com, signed in, on 1 January 2027. The left side shows what ChatGPT showed, the right side runs pastemath itself.
 */
const BY = 2.62;
/** When each thing happens. */
const MARK = 0.75, MARKED = 1.55, ASK = 1.62, QUOTE = 2.3, TYPE = 2.62, SEND = 3.85, PASTE = 5, LEAVE = 8.1, END = 8.5;
/** Where the hand is then, in the chat's own pixels. */
const PATH: [second: number, x: number, y: number][] = [[0, 205, 292], [MARK, 102, 68], [MARKED, 314, 68], [QUOTE - 0.12, 185, 30], [TYPE + 0.55, 313, 338], [SEND + 0.2, 313, 338], [PASTE - 0.15, 205, 292], [END, 205, 292]];

const TEXT = "What is h?", KEYS = [0, 0.07, 0.13, 0.22, 0.34, 0.41, 0.47, 0.6, 0.7, 0.86];
/** Comes up into its place. */
const come = (t: number, at: number, by = 10): CSSProperties => { const p = seg(t, at, at + 0.34); return { opacity: p, transform: `translateY(${(1 - p) * by}px)` }; };

function Scene({ t }: { t: number }) {
  const leg = PATH.findLastIndex(([second]) => t >= second), [a, x0, y0] = PATH[leg]!, [b, x1, y1] = PATH[Math.min(leg + 1, PATH.length - 1)]!;
  // It stands still for a moment before it goes on, except while it selects
  const p = a === MARK ? seg(t, a, b) : seg(t, mix(a, b, 0.14), b);
  const x = mix(x0, x1, p), y = mix(y0, y1, p) - (a === MARK ? 0 : Math.sin(p * Math.PI) * 9);
  const gone = seg(t, LEAVE, LEAVE + 0.3);
  const leaving = (style: CSSProperties): CSSProperties => (gone ? { opacity: 1 - gone } : style);
  const now: Moment = {
    marked: t >= MARK + 0.06 && t < QUOTE ? seg(t, MARK, MARKED) : null,
    ask: t >= ASK && t < QUOTE ? { left: 130, top: 13, ...come(t, ASK, 5) } : undefined,
    quote: t >= QUOTE && t < SEND ? come(t, QUOTE, 6) : undefined,
    typed: t >= TYPE && t < SEND ? TEXT.slice(0, KEYS.filter((k) => t >= TYPE + k).length) : "",
    focused: t >= QUOTE && t < PASTE,
    sent: t >= SEND && gone < 1 ? leaving(come(t, SEND)) : undefined,
    sentLater: leaving(come(t, SEND + 0.07)),
    pasted: t >= PASTE && gone < 1 ? leaving({}) : undefined,
    pressed: Math.abs(t - SEND + 0.06) < 0.08,
  };
  const push = mix(0.97, 1, seg(t, 3.4, 5.6) * (1 - seg(t, 7.2, END)));
  const beam = t < ASK + 0.22 || t > PASTE - 0.5;
  const side = (good: boolean) => <Real by={BY}><Chat good={good} now={now} /></Real>;
  return (
    <div className="stage" style={{ height: "100%" }}>
      <Side label="ChatGPT" note="shows code" zoom={push} cursor={[x * BY, y * BY]} beam={beam}>{side(false)}</Side>
      <Side label="pastemath" note="shows math" good zoom={push} cursor={[x * BY, y * BY]} beam={beam}>{side(true)}</Side>
    </div>
  );
}

film({ Scene, duration: END, open: 5.5, height: 1200 });
