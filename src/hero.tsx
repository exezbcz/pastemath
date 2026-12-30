import { GithubLogo } from "@phosphor-icons/react";
import type { Ref } from "react";
import { CopyButton } from "@/components/copy-button";
import { INSTALL, PROMPT, REPO } from "@/setup";
import { Tool } from "@/tool";

type HeroProps = { github: Ref<HTMLAnchorElement> };

function Words({ github }: HeroProps) {
  return (
    <div className="mx-auto max-w-[780px] pt-4 pb-5 text-center sm:pt-14 sm:pb-10">
      <h1 className="text-[31px] leading-[1.08] tracking-[-0.035em] sm:text-[38px] lg:text-[48px]">Copy and paste math without breaking it</h1>
      <p className="mx-auto mt-4 max-w-[600px] text-[17px] leading-normal text-balance text-muted-foreground">pastemath is a free JavaScript library: KaTeX math copied on your site stays math when pasted.</p>
      <div className="mx-auto mt-6 grid w-fit grid-cols-[auto_auto] justify-center gap-2">
        <a ref={github} className="button button-dark" href={REPO}><GithubLogo weight="fill" className="size-4" aria-hidden="true" />GitHub</a>
        <CopyButton className="button" text={PROMPT}>Setup prompt</CopyButton>
        <CopyButton className="button-dashed col-span-2 gap-3 max-sm:hidden" text={INSTALL}><code className="font-mono text-[13px]">{INSTALL}</code></CopyButton>
      </div>
    </div>
  );
}

/** The real thing, running. */
export function Hero({ github }: HeroProps) {
  return (
    <section id="top" className="mx-auto max-w-[1182px] px-4 sm:px-6">
      <Words github={github} />
      <div id="try" role="group" aria-label="Try pastemath"><Tool /></div>
      <p className="mx-auto mt-3 max-w-[620px] text-center text-[13px] text-balance text-muted-foreground">Made to look like ChatGPT on 30 December 2026. ChatGPT itself doesn't use pastemath, and its box, a rich text editor, would get the LaTeX as text.</p>
    </section>
  );
}
