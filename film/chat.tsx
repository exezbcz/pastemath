import katex from "katex";
import "katex/dist/katex.min.css";
import { useLayoutEffect, useRef } from "react";
import { readRange } from "../src/copy";
import { pastemath } from "../src/pastemath";
import "./chat.css";

pastemath();

const FORMULA = "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";
const html = katex.renderToString(FORMULA, { displayMode: true });
/** What a rich text box like ChatGPT's gets from the same copy, letter by letter. Measured with Cmd+C and Cmd+V in Chrome 159: node launch/probe/editor.mjs */
const BROKEN = "x=−b±b2−4ac2ax=2a−b±b2−4ac";

/** `marked` goes from 0 to 1 while the formula is being selected. */
export function Chat({ fixed, marked, pasted, focused }: { fixed: boolean; marked: number; pasted: boolean; focused: boolean }) {
  const formula = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  // The right side is the real thing: what pastemath copies, pasted into a real textarea
  useLayoutEffect(() => {
    const box = area.current;
    if (!box || !pasted) return;
    const range = document.createRange();
    range.selectNodeContents(formula.current!);
    const copy = readRange(range)!;
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", copy.text);
    clipboardData.setData("text/html", copy.html);
    box.focus();
    box.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    return () => { box.value = ""; };
  }, [pasted]);
  return (
    <div className="chat">
      <div className="answer">
        <p>The <b style={{ fontWeight: 600 }}>quadratic formula</b> is:</p>
        <div className="card"><span className="marked"><i style={{ width: `calc(${marked * 100}% + ${marked * 8}px)` }} /><span ref={formula} dangerouslySetInnerHTML={{ __html: html }} /></span></div>
      </div>
      <div className="composer">
        <div className="text">{fixed ? <textarea ref={area} rows={1} placeholder={focused ? "" : "Ask ChatGPT"} aria-label="Message" /> : <div className={pasted ? "plain" : "plain empty"}>{pasted ? BROKEN : focused ? " " : "Ask ChatGPT"}</div>}</div>
        <div className="row">
          <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="#0d0d0d" strokeWidth="1.9" strokeLinecap="round"><path d="M11 3v16M3 11h16" /></svg>
          <span style={{ flex: 1 }} />
          <svg width="20" height="24" viewBox="0 0 20 24" fill="none" stroke="#0d0d0d" strokeWidth="1.8" strokeLinecap="round"><rect x="6" y="2" width="8" height="13" rx="4" /><path d="M2.5 11.5a7.5 7.5 0 0 0 15 0M10 19v3" /></svg>
          <span className="send" style={{ background: pasted ? "#3b82f6" : "#a3c4fb" }}><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 16.5v-13M4.5 9 10 3.5 15.5 9" /></svg></span>
        </div>
      </div>
    </div>
  );
}
