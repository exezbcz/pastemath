import { GithubLogo } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { MathBox, usePastemath } from "@/chat";
import { CopyButton } from "@/components/copy-button";
import { Panel, Shell } from "@/components/ui/surface";
import { Chooser, Hero, useHero } from "@/hero";
import { asset, cn } from "@/lib/utils";
import { CODE, REPO } from "@/setup";

const wide = "mx-auto max-w-[1182px] px-4 sm:px-6";

/** Real pages at phone width in Chrome 159, 30 December 2026. `pasted` is what a rich text editor got from Cmd+C and Cmd+V: launch/probe/drag.mjs */
const sites = [
  { id: "wikipedia", name: "Wikipedia", pasted: "x=−b±b2−4ac2a," },
  { id: "arxiv", name: "arXiv", pasted: "Attention(Q,K,V)=softmax(QKTdk)V" },
  { id: "huggingface", name: "Hugging Face", pasted: "q(xt∣xt−1)=N(xt;1−βtxt−1,βtI)." },
];

const questions = [
  { q: "Can I use it in ChatGPT?", a: "No. pastemath is for people who build websites. It is not a browser extension, and ChatGPT does not use it." },
  { q: "Which formulas does it copy?", a: "The ones a page draws with KaTeX, as ChatGPT does. The LaTeX is already in the page, and pastemath puts it into the clipboard." },
  { q: "Which text boxes show the formula?", a: "Every textarea. A rich text editor such as TipTap gets clean LaTeX as text, not a drawn formula." },
  { q: "What if the LaTeX comes from somewhere else?", a: "It stays as text, unless the same formula is on the page. Hand pastemath your KaTeX as render, and it draws that LaTeX too." },
  { q: "Where was it tested?", a: "With real copying and pasting in Chrome's engine and in Safari's, on a Mac. Not yet in Firefox." },
];

export function Page() {
  const github = useRef<HTMLAnchorElement>(null);
  const nav = useRef<HTMLAnchorElement>(null);
  const hero = useHero();
  usePastemath();
  // One black GitHub button on screen at a time: the hero's, then the navbar's once the hero's has scrolled under it.
  useEffect(() => {
    const watch = new IntersectionObserver(([top]) => nav.current!.classList.toggle("button-dark", !top!.isIntersecting), { rootMargin: "-56px 0px 0px" });
    watch.observe(github.current!);
    return () => watch.disconnect();
  }, [hero.shown]);

  return (
    <>
      <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md">
        <div className={cn(wide, "flex h-14 items-center justify-between")}>
          <div className="text-[15px] font-medium tracking-tight">
            <a className="text-muted-foreground transition-colors hover:text-foreground" href="https://ondrejpulc.com">andrewpulc</a>
            <span className="mx-px text-muted-foreground" aria-hidden="true">/</span>
            <a href="/pastemath/">pastemath</a>
          </div>
          <a ref={nav} className="button" href={REPO}><GithubLogo weight="fill" className="size-4" aria-hidden="true" />GitHub</a>
        </div>
      </header>

      <main>
        <Hero shown={hero.shown} github={github} />

        <div className={wide}>
          {/* If big sites have the problem: three real pictures of it, each tried today. */}
          <section id="sites" className="mt-28">
            <h2>ChatGPT is not the only one</h2>
            <p className="prose-quiet mt-3 mb-8">I copied the blue part of each page and pasted it into a text editor. This is what was left of the formula, in Chrome on 30 December 2026.</p>
            <ul className="grid gap-x-5 gap-y-6 sm:grid-cols-3">
              {sites.map((site) => (
                <li key={site.id} className="min-w-0">
                  <img src={asset(`sites/${site.id}.webp`)} width={804} height={640} loading="lazy" decoding="async" className="block h-auto w-full rounded-2xl ring-1 ring-black/8" alt={`A formula selected on ${site.name}`} />
                  <h3 className="mt-3">{site.name}</h3>
                  <p className="mt-0.5 text-[15px] leading-normal wrap-anywhere text-muted-foreground">{site.pasted}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="value" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>Your site still gets plain LaTeX</h2>
              <p className="prose-quiet mt-3">People see the formula. The textarea holds its LaTeX, so nothing changes in how you save or send it.</p>
              <p className="prose-quiet">One Backspace deletes a whole formula, and undo brings it back.</p>
            </div>
            <Value />
          </section>

          <section id="use" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>Add it to your site</h2>
              <p className="prose-quiet mt-3">Call it once, with any framework. It is 8 KB, and your visitors install nothing.</p>
            </div>
            <Shell className="min-w-0">
              <div className="flex h-9 items-center justify-between pr-1 pb-1 pl-3 text-[13px] font-medium">
                main.js
                <CopyButton className="button-quiet" text={CODE} />
              </div>
              <Panel><pre className="overflow-x-auto p-3 font-mono text-[12px] leading-6 sm:p-5 sm:text-[13px]"><code>{CODE}</code></pre></Panel>
            </Shell>
          </section>

          {/* Three to five questions. Each answer makes sense on its own, and the limits are said here. */}
          <section id="questions" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>Questions</h2>
              <p className="prose-quiet mt-3">Found a formula that breaks? <a className="link" href={`${REPO}/issues`}>Send it to me</a>.</p>
            </div>
            <Shell>
              <Panel className="divide-y px-5 py-1">
                {questions.map(({ q, a }) => (
                  <div key={q} className="py-4">
                    <h3>{q}</h3>
                    <p className="mt-1 text-[15px] leading-normal text-pretty text-muted-foreground">{a}</p>
                  </div>
                ))}
              </Panel>
            </Shell>
          </section>
        </div>
      </main>

      <footer className={cn(wide, "mt-28")}>
        <div className="flex flex-wrap justify-between gap-x-10 gap-y-2 border-t py-8 text-[14px] text-muted-foreground">
          <p>Free and open source, MIT license.</p>
          <p>Made by <a className="link" href="https://ondrejpulc.com">Ondřej Pulc</a> while building <a className="link" href="https://widemind.app">WideMind</a>.</p>
        </div>
      </footer>
      <Chooser pick={hero.pick} choose={hero.choose} />
    </>
  );
}

/** What you see in the box, and what the site reads from it. */
function Value() {
  const [text, setText] = useState("");
  return (
    <Shell className="min-w-0">
      <div className="flex h-9 items-center pb-1 pl-3 text-[13px] font-medium">What people see</div>
      <Panel className="min-h-[92px] px-5 py-3"><MathBox name="sum" label="A text box with pastemath" onText={setText} /></Panel>
      <div className="flex h-10 items-center pt-1 pl-3 text-[13px] font-medium">What your site gets</div>
      <Panel className="min-h-[72px] px-5 py-4 font-mono text-[13px] leading-6 wrap-anywhere whitespace-pre-wrap" aria-live="off">{text}</Panel>
    </Shell>
  );
}
