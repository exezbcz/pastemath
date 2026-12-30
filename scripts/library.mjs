// npm run library   Builds lib/ from src/pastemath.ts. lib/ is in git, so the package also installs straight from GitHub.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { gzipSync } from "node:zlib";

rmSync("lib", { recursive: true, force: true });
await build({ entryPoints: ["src/pastemath.ts"], outfile: "lib/pastemath.js", bundle: true, format: "esm", target: "es2022" });
execFileSync("npx", ["tsc", "src/pastemath.ts", "--declaration", "--emitDeclarationOnly", "--outDir", "lib", "--target", "es2022", "--module", "esnext", "--moduleResolution", "bundler", "--lib", "es2023,dom,dom.iterable", "--strict", "--skipLibCheck"], { stdio: "inherit" });
const min = await build({ entryPoints: ["src/pastemath.ts"], bundle: true, minify: true, format: "esm", write: false });
console.log(`${(gzipSync(min.outputFiles[0].contents).length / 1000).toFixed(1)} KB, min+gzip`);
