import { GithubLogo } from "@phosphor-icons/react";
import type { Ref } from "react";
import { CopyButton } from "@/components/copy-button";
import { Lens } from "@/lens";
import { INSTALL, PROMPT, REPO } from "@/setup";
import { Tool } from "@/tool";

type HeroProps = { github: Ref<HTMLAnchorElement> };

function Words({ github }: HeroProps) {
  return (
    <div className="mx-auto max-w-[780px] pt-4 pb-5 text-center sm:pt-14 sm:pb-10">
      <h1 className="text-[31px] leading-[1.08] tracking-[-0.035em] sm:text-[38px] lg:text-[48px]">Math stays math when you quote or paste it</h1>
      <p className="mx-auto mt-4 max-w-[600px] text-[17px] leading-normal text-balance text-muted-foreground">In ChatGPT it turns into code. pastemath is a free library for AI chats that use KaTeX.</p>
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
    <section id="top" className="relative isolate overflow-x-clip">
      <Lens />
      <div className="mx-auto max-w-[1182px] px-4 sm:px-6">
        <Words github={github} />
        <div id="try" role="group" aria-label="Try pastemath"><Tool /></div>
        <p className="mx-auto mt-3 max-w-[620px] text-center text-[13px] text-balance text-muted-foreground">Made to look like ChatGPT, signed in, on 1 January 2027. pastemath works in the chat you build, not in ChatGPT.</p>
      </div>
    </section>
  );
}
