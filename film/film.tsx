import { film, mix, seg, Side } from "./stage";

/*
 * The first second decides: somebody who knows nothing sees what goes wrong on the left and what they get on the right (film.md in the yap skill).
 * Every picture is a function of t, in seconds. scripts/film.mjs steps through it at 60 frames a second.
 * Put the real thing into the two sheets: import it from "@/…" and wrap it in <Real>, and give it the real output, never a drawing.
 * Wide things: className="stage stacked" puts one side above the other. A tool that shows before and after itself needs no sides, just <Real> filling the stage.
 */
const LINES = [760, 700, 780, 460, 740, 780, 690, 520, 770, 720, 600];

function Page({ marked, shown }: { marked: number; shown: number }) {
  return (
    <div style={{ position: "relative", padding: "84px 76px" }}>
      <div style={{ position: "absolute", left: 56, top: 60, width: 804, height: marked, borderRadius: 14, opacity: shown, background: "rgb(0 96 255 / 0.25)" }} />
      {LINES.map((width, i) => <div key={i} style={{ width, height: 40, marginBottom: 46, borderRadius: 10, background: "#dcdce0" }} />)}
    </div>
  );
}

function Scene({ t }: { t: number }) {
  const go = seg(t, 0.5, 3); // the one action
  const back = seg(t, 5.2, 6.6); // the hand comes home while the camera is still moving, so two moves always overlap
  const push = seg(t, 0.4, 4.6) * (1 - seg(t, 5, 6.8)); // one slow camera move of 6%, ending where the sheets just fit
  const shown = seg(t, 0.5, 0.8) * (1 - seg(t, 5, 5.5));
  const cursor: [number, number] = [mix(mix(118, 618, go), 118, back), mix(mix(122, 702, go), 122, back)];
  return (
    <div className="stage" style={{ height: "100%" }}>
      <Side label="REPLACE" note="what goes wrong" zoom={mix(0.94, 1, push)} cursor={cursor}><Page marked={mix(80, 660, go)} shown={shown} /></Side>
      <Side label="pastemath" note="what you get" good zoom={mix(0.94, 1, push)} cursor={cursor}><Page marked={mix(80, 660, go)} shown={shown} /></Side>
    </div>
  );
}

film({ Scene, duration: 7, open: 1.9 });
