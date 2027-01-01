import { GithubLogo } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { MathBox, usePastemath } from "@/chat";
import { CopyButton } from "@/components/copy-button";
import { Panel, Shell } from "@/components/ui/surface";
import { Chooser, Hero, useHero } from "@/hero";
import { asset, cn } from "@/lib/utils";
import { CODE, INSTALL, REPO } from "@/setup";
import { Tag } from "@/tool";

const wide = "mx-auto max-w-[1182px] px-4 sm:px-6";

/** Real pages at phone width in Chrome 159, 30 December 2026. `pasted` is what a rich text editor got from a real mouse, Cmd+C and Cmd+V. */
const sites = [
  { id: "wikipedia", name: "Wikipedia", pasted: "x=−b±b2−4ac2a," },
  { id: "arxiv", name: "arXiv", pasted: "Attention(Q,K,V)=softmax(QKTdk)V" },
  { id: "huggingface", name: "Hugging Face", pasted: "q(xt∣xt−1)=N(xt;1−βtxt−1,βtI)." },
];

const questions = [
  { q: "Can I use it in ChatGPT?", a: "No. It is for sites that you build. What you copy in ChatGPT, signed in, can be drawn on your site, if you give pastemath your KaTeX." },
  { q: "Which formulas does it copy?", a: "The ones a page draws with KaTeX, as ChatGPT does. The LaTeX is already in the page, and pastemath puts it into the clipboard." },
  { q: "Which text boxes show the formula?", a: "Every textarea, also one that is added later. A rich text editor gets the LaTeX as text." },
  { q: "Does it draw quotes and sent messages?", a: "Yes. selectedText() gives your quote button the selection as LaTeX, and drawMath() draws it. The code that draws your answers can do that too." },
  { q: "Where was it tested?", a: "With real copying and pasting in Chrome's engine and in Safari's, on a Mac. Not yet on a phone or in Firefox." },
];

export function Page() {
  const github = useRef<HTMLAnchorElement>(null);
  const nav = useRef<HTMLAnchorElement>(null);
  usePastemath();
  const { pick, choose, shown } = useHero();
  // One black GitHub button on screen at a time: the hero's, then the navbar's once the hero's has scrolled under it.
  useEffect(() => {
    const watch = new IntersectionObserver(([top]) => nav.current!.classList.toggle("button-dark", !top!.isIntersecting), { rootMargin: "-56px 0px 0px" });
    watch.observe(github.current!);
    return () => watch.disconnect();
  }, []);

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
        <Hero shown={shown} github={github} />

        <div className={wide}>
          {/* If big sites have the problem: three real pictures of it, each tried today. */}
          <section id="sites" className="mt-28">
            <h2>On other sites, copied math falls apart</h2>
            <p className="prose-quiet mt-3 mb-8">I copied the blue part of each page into a rich text editor, ProseMirror. This is what was left of the formula, in Chrome on 30 December 2026.</p>
            <ul className="grid gap-x-5 gap-y-6 sm:grid-cols-3">
              {sites.map((site) => (
                <li key={site.id} className="min-w-0">
                  <img src={asset(`sites/${site.id}.webp`)} width={804} height={316} loading="lazy" decoding="async" className="block h-auto w-full rounded-2xl ring-1 ring-black/8" alt={`A formula selected on ${site.name}`} />
                  <h3 className="mt-3">{site.name}</h3>
                  <p className="mt-2 rounded-2xl bg-white px-4 py-3 text-[16px] leading-normal wrap-anywhere ring-1 ring-black/8">{site.pasted}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* The same words selected twice in Chrome 159, without pastemath and with it */}
          <section id="selection" className="mt-28">
            <h2>Selected math is one clean shape</h2>
            <p className="prose-quiet mt-3 mb-8">Browsers color every letter of a formula on its own. pastemath uses <a className="link" href="https://ondrejpulc.com/textglide">textglide</a> to draw one outline around exactly what you copy.</p>
            <div className="grid gap-x-5 gap-y-6 rounded-[28px] bg-surface px-3 pt-4 pb-3 sm:grid-cols-2 sm:p-9">
              {[{ id: "browser", name: "Browser", note: "a box per letter" }, { id: "outline", name: "pastemath", note: "one outline", good: true }].map(({ id, ...tag }) => (
                <div key={id} className="grid min-w-0 justify-items-center gap-3">
                  <Tag {...tag} />
                  <img src={asset(`selection/${id}.webp`)} width={1000} height={400} loading="lazy" decoding="async" className="block h-auto w-full rounded-2xl ring-1 ring-black/8" alt={tag.good ? "The same sentence with one blue shape around all of it" : "A sentence with two formulas, selected: every letter has a blue box of its own, with gaps between them"} />
                </div>
              ))}
            </div>
          </section>

          <section id="value" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>Your site still gets plain LaTeX</h2>
              <p className="prose-quiet mt-3">People see the formula. The textarea holds its LaTeX, so nothing changes in how you save or send it.</p>
            </div>
            <Value />
          </section>

          <section id="use" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>Add it to your site</h2>
              <p className="prose-quiet mt-3">Call it once for copying and pasting. Quotes and sent messages take a line each. It is 14 KB (min+gzip), and your visitors install nothing.</p>
            </div>
            <Shell className="min-w-0">
              {/* On a phone the hero doesn't show it */}
              <Panel className="mb-1.5 overflow-x-auto p-3 font-mono text-[12px] leading-6 sm:hidden"><code>{INSTALL}</code></Panel>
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
      <Chooser pick={pick} choose={choose} />
    </>
  );
}

/** What you see in the box, and what the site reads from it. */
function Value() {
  const [text, setText] = useState("");
  return (
    <Shell className="min-w-0">
      <div className="flex h-9 items-center pb-1 pl-3 text-[13px] font-medium">What people see</div>
      <Panel className="px-5 py-4 [&_.katex]:whitespace-nowrap"><MathBox name="answer" label="A text box with pastemath" onText={setText} /></Panel>
      <div className="flex h-10 items-center pt-1 pl-3 text-[13px] font-medium">What your site gets</div>
      <Panel className="min-h-14 px-5 py-4 font-mono text-[13px] leading-6 wrap-anywhere whitespace-pre-wrap" aria-live="off">{text}</Panel>
    </Shell>
  );
}
