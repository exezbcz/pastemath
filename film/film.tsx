import { Chat } from "./chat";
import { film, mix, Real, seg, Side } from "./stage";

/*
 * A sentence with two formulas from an answer, copied and pasted into the message box. Every picture is a function of t, in seconds.
 * The page is drawn after chatgpt.com, with its real sizes. The right side runs pastemath itself, the left side shows the text that was measured.
 */
const BY = 3.36;
/** From the first letter to after the full stop. */
const FROM = [21, 34] as const, TO = [198, 62] as const, BOX = [168, 282] as const;
const PASTE = 2.9, CLEAR = 6.2, END = 7;

function Scene({ t }: { t: number }) {
  const mark = seg(t, 0.5, 1.4);
  const go = seg(t, 1.6, 2.5);
  const back = seg(t, 5.7, 6.95);
  const pasted = t >= PASTE && t < CLEAR;
  const focused = t >= 2.55 && t < CLEAR;
  const x = mix(mix(mix(FROM[0], TO[0], mark), BOX[0], go), FROM[0], back), y = mix(mix(mix(FROM[1], TO[1], mark), BOX[1], go), FROM[1], back);
  const push = mix(0.965, 1, seg(t, 1.4, 4.4) * (1 - seg(t, 5.4, 6.95)));
  const side = (fixed: boolean) => <Real by={BY}><Chat fixed={fixed} reach={t < 0.5 || t >= 2.55 ? null : t < 1.5 ? [x, y] : [...TO]} pasted={pasted} focused={focused} /></Real>;
  return (
    <div className="stage" style={{ height: "100%" }}>
      <Side label="ChatGPT" note="copy-paste breaks" zoom={push} cursor={[x * BY, y * BY]} beam>{side(false)}</Side>
      <Side label="pastemath" note="copy-paste works" good zoom={push} cursor={[x * BY, y * BY]} beam>{side(true)}</Side>
    </div>
  );
}

film({ Scene, duration: END, open: 3.4 });
