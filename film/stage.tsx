import { MotionGlobalConfig } from "motion/react";
import type { ComponentType, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "@/site.css";
import "./film.css";

const clamp = (v: number) => Math.min(1, Math.max(0, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Zero speed and zero acceleration at both ends, so no move starts or stops with a jolt. */
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** 0 before second a, 1 after second b, and smooth between them. */
export const seg = (t: number, a: number, b: number) => smooth(clamp((t - a) / (b - a)));

/**
 * One side of a comparison. `good` gives the green check, without it the grey cross.
 * `label` is who does it, `note` is what you get from them, in two words a stranger understands: "Browser" "whole rows", "straightdown" "one column".
 * `cursor` is where it points, in the sheet's own pixels: a spot in <Real by={3.5}> times 3.5. The camera takes it along.
 */
export function Side({ label, note, good, zoom = 1, cursor, beam, children }: { label: string; note: string; good?: boolean; zoom?: number; cursor?: [number, number]; beam?: boolean; children: ReactNode }) {
  return (
    <div className="side">
      <div className="pill">
        <svg viewBox="0 0 36 36" fill="none" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" stroke="#fff">
          <circle cx="18" cy="18" r="18" fill={good ? "#1f9d57" : "#a3a4aa"} stroke="none" />
          <path d={good ? "m10.8 18.7 5.4 5.2 9.4-11.3" : "m12.5 12.5 11 11m0-11-11 11"} />
        </svg>
        {label}<i>{note}</i>
      </div>
      <div className="film-sheet" style={{ transform: `scale(${zoom})` }}>{children}</div>
      {cursor && <div className="film-sheet over" style={{ transform: `scale(${zoom})` }}><Cursor at={cursor} beam={beam} /></div>}
    </div>
  );
}

/** The arrow, or with `beam` the cursor that browsers show over text. */
export function Cursor({ at: [x, y], beam }: { at: [number, number]; beam?: boolean }) {
  if (beam) return (
    <svg className="cursor beam" style={{ transform: `translate(${x - 41}px, ${y - 41}px)` }} viewBox="0 0 28 28" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {[["#fff", 4.4], ["#0c0c0d", 1.8]].map(([stroke, width]) => <path key={stroke} stroke={stroke as string} strokeWidth={width} d="M9.5 4c2.6 0 4.5.7 4.5 2.6v14.8c0 1.9-1.9 2.6-4.5 2.6M18.5 4C15.9 4 14 4.7 14 6.6m0 14.8c0 1.9 1.9 2.6 4.5 2.6M11.5 15.2h5" />)}
    </svg>
  );
  return <svg className="cursor" style={{ transform: `translate(${x - 13.7}px, ${y - 6.9}px)` }} viewBox="0 0 28 28"><path d="M6 3v18l4.6-4.4 3 6.9 3.4-1.5-3-6.7h6.4z" fill="#0c0c0d" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>;
}

/** The project's own components at film size. 14 px text at `by={3.5}` is about as big as the text in the approved film. */
export const Real = ({ by = 3.5, children }: { by?: number; children: ReactNode }) => <div style={{ zoom: by, flex: "1 1 0", minWidth: 0 }}>{children}</div>;

/** `open` is the second the loop starts on: in the middle of the action, when the left side is already going wrong. X shows that frame as the still picture. */
export function film({ Scene, duration, open, width = 1920, height = 1440 }: { Scene: ComponentType<{ t: number }>; duration: number; open: number; width?: number; height?: number }) {
  MotionGlobalConfig.skipAnimations = true;
  const root = createRoot(document.getElementById("stage")!);
  const seek = (second: number) => flushSync(() => root.render(<div id="frame" style={{ width, height }}><Scene t={(second + open) % duration} /></div>));
  seek(0);
  Object.assign(window, { film: { width, height, duration, open, seek } });
}
