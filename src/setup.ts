export const REPO = "https://github.com/exezbcz/pastemath";

/** Works from the first push. Change it to `npm install pastemath` once the package is on npm. */
export const INSTALL = "npm install exezbcz/pastemath";

export const CODE = `REPLACE: the shortest code that works`;

/** What "Setup prompt" copies, for an AI that works in someone's project. */
export const PROMPT = `Add pastemath to this project. REPLACE: the problem in one sentence, and what pastemath does about it in one.

1. Find the places that have this problem: REPLACE. If there are none, stop and tell me.
2. Look for code that already handles it. If there is some, tell me what it does before you add anything.
3. Run: ${INSTALL} (or the same with the package manager this project uses). Then read node_modules/pastemath/README.md and follow it, because it matches the installed version.
4. REPLACE: where to call it, and how to turn it off again.
5. Test it: REPLACE with what to do and what should happen.

At the end, tell me what you changed and what you could not test.
`;
