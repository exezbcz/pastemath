import "katex/dist/katex.min.css";
import "./chat.css";
import { useCallback, useEffect, useLayoutEffect, useRef, type ClipboardEvent as Paste, type RefObject } from "react";
import { cn } from "@/lib/utils";
import { readRange } from "./copy";
import formulas from "./formulas.json";
import { pastemath } from "./pastemath";

export type Name = keyof typeof formulas;

/** Switches pastemath on, for the whole page. It is on before the effects of the boxes in it, which paste. */
export const usePastemath = () => useLayoutEffect(() => pastemath(), []);

/** KaTeX's own output, made by scripts/formulas.mjs. */
export function Formula({ name, className, ref }: { name: Name; className?: string; ref?: RefObject<HTMLDivElement | null> }) {
  return <div ref={ref} className={className} dangerouslySetInnerHTML={{ __html: formulas[name].html }} />;
}

/** What a rich text editor keeps of a copy: the text, and an empty line between paragraphs. The same as ProseMirror, letter by letter, in Chrome and in WebKit: launch/probe/today.mjs */
const textOf = (html: string) => {
  const page = new DOMParser().parseFromString(html, "text/html");
  page.querySelectorAll("annotation").forEach((a) => a.remove());
  page.querySelectorAll("p, div").forEach((block) => { block.prepend("\n\n"); block.append("\n\n"); });
  return (page.body.textContent ?? "").replace(/\s*\n\s*\n\s*/gu, "\n\n").trim();
};

/**
 * A text box as it is today. It takes a paste like a rich text editor, and nothing in `Today` reaches pastemath,
 * so a copy from there is the browser's own.
 */
export function TodayBox({ name, placeholder = "", className }: { name?: Name; placeholder?: string; className?: string }) {
  const paste = (event: Paste) => {
    event.preventDefault();
    const html = event.clipboardData.getData("text/html");
    document.execCommand("insertText", false, html ? textOf(html) : event.clipboardData.getData("text/plain"));
  };
  return <div className={cn("box", className)} contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Message, without pastemath" data-placeholder={placeholder} spellCheck={false} onPaste={paste}>{name && textOfFormula(name)}</div>;
}

const TAGS = /<annotation[^]*?<\/annotation>|<[^>]+>/gu;
const textOfFormula = (name: Name) => formulas[name].html.replace(TAGS, "").replaceAll("&nbsp;", " ");

export const Today = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={className} onCopy={(e) => e.stopPropagation()} onPaste={(e) => e.stopPropagation()}>{children}</div>;

/** A real textarea with a formula already pasted into it, by pastemath and through its own copy. */
export function MathBox({ name, placeholder, className, label = "Message, with pastemath", onText }: { name?: Name; placeholder?: string; className?: string; label?: string; onText?: (text: string) => void }) {
  const area = useRef<HTMLTextAreaElement>(null), source = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!name) return;
    const range = document.createRange();
    range.selectNodeContents(source.current!);
    const copy = readRange(range)!, clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", copy.text);
    clipboardData.setData("text/html", copy.html);
    area.current!.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, [name]);
  return (
    <>
      {name && <div hidden><Formula ref={source} name={name} /></div>}
      <textarea ref={area} className={cn("box", className)} rows={1} placeholder={placeholder} aria-label={label} spellCheck={false} onInput={(e) => onText?.(e.currentTarget.value)} />
    </>
  );
}

/** One answer and the message box under it. */
export function Chat({ good, empty }: { good?: boolean; empty?: boolean }) {
  const focus = useCallback((e: React.MouseEvent) => { if (!(e.target as Element).closest(".composer-text")) (e.currentTarget.querySelector(".composer-text [contenteditable='plaintext-only'], .composer-text textarea") as HTMLElement).focus(); }, []);
  const box = good ? <MathBox name={empty ? undefined : "roots"} placeholder="Ask ChatGPT" /> : <TodayBox name={empty ? undefined : "roots"} placeholder="Ask ChatGPT" />;
  return (
    <div className="chat">
      <div>
        <p>The <b className="font-semibold">quadratic formula</b> is:</p>
        <Formula name="roots" className="chat-formula" />
      </div>
      <div className="composer" onClick={focus}>
        <div className="composer-text">{box}</div>
        <div className="composer-row" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="#0d0d0d" strokeWidth="1.9" strokeLinecap="round"><path d="M11 3v16M3 11h16" /></svg>
          <span className="flex-1" />
          <svg width="18" height="22" viewBox="0 0 20 24" fill="none" stroke="#0d0d0d" strokeWidth="1.8" strokeLinecap="round"><rect x="6" y="2" width="8" height="13" rx="4" /><path d="M2.5 11.5a7.5 7.5 0 0 0 15 0M10 19v3" /></svg>
          <span className="composer-send"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 16.5v-13M4.5 9 10 3.5 15.5 9" /></svg></span>
        </div>
      </div>
    </div>
  );
}
