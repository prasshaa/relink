# Deployment

Concept prototype. Simulated data. Not a Google product.

## Local

Requires Node.js 22 or newer.

```bash
npm install
npm test
npm run eval
npm run build
npm run demo
```

`npm run build` runs Vite and writes `dist/`. Asset URLs are relative (`base: "./"` in `vite.config.ts`), so the same folder works at the root of a host or under `/<repo>/`.

`npm run demo` builds, then serves `dist` with Vite preview on port 43123. Open http://127.0.0.1:43123. There is no API process. The page holds the fixtures and the rules router in the browser. Refreshing restores the sample. The public site stays in Rules mode. A Gemini key is not part of the build. Model mode uses a key the viewer pastes into that tab and calls Gemini 3.5 Flash Lite (`GEMINI_MODEL` in `src/copilot/gemini.ts`). New API keys 404 on `gemini-2.5-flash`, so that constant is where the model is swapped.

`npm run mcp` is separate. It starts the stdio MCP server for a local client. That process can append `data/audit.log`. The static page does not.

`npm run eval` writes `artifacts/eval-report.json`.

## Public demo

GitHub Actions workflow `.github/workflows/pages.yml` runs on a push to `main`. It installs dependencies, runs tests and evals, builds, and deploys `dist` with the official Pages actions. The site URL is the Pages URL GitHub prints for that repository, usually `https://<user>.github.io/<repo>/`.

The workflow does not run from this feature branch. It runs after the branch is merged to `main`. Until then, use `npm run demo`.

Pages must be allowed to deploy from GitHub Actions (Settings, Pages, source: GitHub Actions). The workflow sets the `github-pages` environment.

## What the static build contains

HTML, CSS, and JavaScript. The JavaScript includes `mock.json` and the store. It does not include the MCP SDK. That package is only imported by `src/mcp/stdio.ts`, which Vite does not bundle into the page.
