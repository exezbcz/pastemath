import { Check, Copy } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

/** Copies text and says so: with a green check, or with the word when the button is only the word. */
export function CopyButton({ text, children, className }: { text: string; children?: React.ReactNode; className: string }) {
  const [copied, setCopied] = useState(false);
  const back = useRef(0);
  useEffect(() => () => clearTimeout(back.current), []);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    clearTimeout(back.current);
    back.current = window.setTimeout(() => setCopied(false), 1500);
  };
  const Icon = copied ? Check : Copy;
  return (
    <button type="button" className={className} onClick={copy}>
      {children}
      <span className={children ? "sr-only" : undefined} aria-live="polite">{copied ? "Copied" : children ? "" : "Copy"}</span>
      {children && <Icon weight={copied ? "bold" : "regular"} className={copied ? "size-4 text-positive" : "size-4 text-muted-foreground"} aria-hidden="true" />}
    </button>
  );
}
