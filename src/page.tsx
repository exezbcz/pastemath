import { GithubLogo } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { Clip } from "@/components/clip";
import { CopyButton } from "@/components/copy-button";
import { Panel, Shell } from "@/components/ui/surface";
import { Chooser, Hero, useHero } from "@/hero";
import { asset, cn } from "@/lib/utils";
import { CODE, REPO } from "@/setup";

const wide = "mx-auto max-w-[1182px] px-4 sm:px-6";

const sites = [{ id: "REPLACE", name: "REPLACE: a site everyone knows", note: "REPLACE: what goes wrong there" }];

const differences = [{ title: "REPLACE: one thing that goes wrong", text: "REPLACE: what happens now.", clip: "one", label: "REPLACE: what the clip shows" }];

const questions = [{ q: "What is pastemath?", a: "REPLACE: pastemath is a free…" }];

export function Page() {
  const github = useRef<HTMLAnchorElement>(null);
  const nav = useRef<HTMLAnchorElement>(null);
  const hero = useHero();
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
            <h2>REPLACE: who else has this problem</h2>
            <p className="prose-quiet mt-3 mb-8">REPLACE: what the pictures show, in which browser, on which day.</p>
            <ul className="grid gap-x-5 gap-y-6 sm:grid-cols-3">
              {sites.map((site) => (
                <li key={site.id}>
                  <img src={asset(`sites/${site.id}.webp`)} width={804} height={640} loading="lazy" decoding="async" className="block h-auto w-full rounded-2xl ring-1 ring-black/8" alt={`${site.name}. ${site.note}.`} />
                  <h3 className="mt-3">{site.name}</h3>
                  <p className="text-[15px] text-muted-foreground">{site.note}</p>
                </li>
              ))}
            </ul>
          </section>

          {/* Optional: up to three differences, each one clip or picture and one sentence. */}
          <section id="why" className="mt-28">
            <h2>REPLACE: the problem, as people would search for it</h2>
            <p className="prose-quiet mt-3 mb-8">REPLACE: why it happens. What this does instead.</p>
            <div className="grid gap-3">
              {differences.map((d) => (
                <Shell key={d.clip} className="grid items-center overflow-hidden p-0 md:grid-cols-[1fr_1.9fr]">
                  <div className="p-6 pb-0 md:p-8">
                    <h3>{d.title}</h3>
                    <p className="mt-1.5 text-[15px] leading-normal text-pretty text-muted-foreground">{d.text}</p>
                  </div>
                  <Clip name={d.clip} label={d.label} />
                </Shell>
              ))}
            </div>
          </section>

          {/* Optional: only if someone has to set it up. */}
          <section id="use" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>REPLACE: add it in one call</h2>
              <p className="prose-quiet mt-3">REPLACE: one sentence.</p>
            </div>
            <Shell className="min-w-0">
              <div className="flex h-9 items-center justify-between pr-1 pb-1 pl-3 text-[13px] font-medium">
                example.ts
                <CopyButton className="button-quiet" text={CODE} />
              </div>
              <Panel><pre className="overflow-x-auto p-3 font-mono text-[12px] leading-6 sm:p-5 sm:text-[13px]"><code>{CODE}</code></pre></Panel>
            </Shell>
          </section>

          {/* Three to five questions. Each answer makes sense on its own, and the limits are said here. */}
          <section id="questions" className="mt-28 grid items-start gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h2>Questions</h2>
              <p className="prose-quiet mt-3">REPLACE: Found a case where it fails? <a className="link" href={`${REPO}/issues`}>Send it to me</a>.</p>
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
