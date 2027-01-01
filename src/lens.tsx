import { memo, useEffect, useRef, useState } from "react";
import { codeOf, Formula, type Name } from "@/chat";
import "./lens.css";

/** Mostly formulas that are about as wide as their code, so that the circle has no holes. */
const names: Name[] = ["quote", "energy", "binomial", "bayes", "trig", "pythagoras", "options", "series", "log", "roots", "gas", "variance", "parabola", "euler", "interest", "distance", "circle"];
/** `many` in each row, and 15 rows. */
const rows = (many: number) => Array.from({ length: 15 }, (_, row) => Array.from({ length: many }, (_, i) => names[(row * 5 + i) % names.length]!));

/** Each place is as wide as the code and the math of it, so that both layers lie exactly on each other. */
const Field = memo(({ many, drawn }: { many: number; drawn?: boolean }) => (
  <div className="field">
    {rows(many).map((row, i) => <div key={i} style={{ marginLeft: -((i * 97) % 210) }}>{row.map((name, n) => <span key={n}><i className={drawn ? "invisible" : ""}>{codeOf(name)}</i>{drawn && <Formula name={name} />}</span>)}</div>)}
  </div>
));

/** Everything is code. Around the mouse it blurs, and the math appears on it. */
export function Lens() {
  const root = useRef<HTMLDivElement>(null);
  // The code comes once the page runs, so it is no text of the page, and the math with the first move of a mouse
  const [many, setMany] = useState(0), [used, setUsed] = useState(false);
  useEffect(() => {
    setMany(Math.ceil(innerWidth / 160) + 3);
    const follow = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const box = root.current!.getBoundingClientRect(), on = e.target instanceof Element && !!e.target.closest("#top") && !e.target.closest("#try");
      root.current!.toggleAttribute("data-on", on);
      if (!on) return;
      setUsed(true);
      root.current!.style.setProperty("--x", `${e.clientX - box.left}px`);
      root.current!.style.setProperty("--y", `${e.clientY - box.top}px`);
    };
    const leave = () => root.current!.removeAttribute("data-on");
    addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => { removeEventListener("pointermove", follow); document.documentElement.removeEventListener("pointerleave", leave); };
  }, []);
  return (
    <div ref={root} className="back-lens" aria-hidden="true">
      {many > 0 && <Field many={many} />}
      <div className="lens blur"><div>{used && <Field many={many} />}</div></div>
      <div className="lens"><div>{used && <Field many={many} drawn />}</div></div>
    </div>
  );
}
