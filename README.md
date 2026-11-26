# Relink

Concept prototype, not a Google product. Simulated data only.

Advertisers and agencies connect Google Ads to Merchant Center, YouTube, and Analytics, then often stop before anyone uses the link. Relink is a proposed extension of Data manager, Connected products. The thesis is discover, connect, and utilise: decide the link is relevant, get the right person to approve it, and see whether a campaign actually uses it.

Three situations carry the demo:

1. **Aurora Retail** is not linked to Merchant Center. Ravi can ask Priya to propose it. He cannot create the request himself.
2. **Lotus Tea** has been waiting 9 days for an Ads admin to accept.
3. **Pacific Bikes** is linked, and no Shopping campaign uses the catalogue. Three managers already point at the account, so a fourth cannot be added.

## Live demo

[https://prasshaa.github.io/relink/](https://prasshaa.github.io/relink/)

The GitHub Actions workflow publishes this site from `main` to GitHub Pages. The public demo runs in Rules mode. It does not ship a Gemini key. Model mode in the co-pilot panel uses a key you paste for that tab only, stored in `sessionStorage`. Without a key the panel says Rules mode.

## Screens

![Opportunities, with the three cards](artifacts/screenshots/s3-opportunities.png)

![Connected products](artifacts/screenshots/s1-connected-products.png)

![Link drawer](artifacts/screenshots/s2-link-details.png)

![Access preview](artifacts/screenshots/s4-access.png)

![Co-pilot handoff](artifacts/screenshots/s5-copilot-handoff.png)

![After the simulated approval](artifacts/screenshots/s2-after-simulated-approval.png)

## Run

Node.js 22 or newer.

```bash
npm install
npm test
npm run eval
npm run build
npm run demo
```

Open http://127.0.0.1:43123. The page is a static build. There is no API server. `npm run mcp` is a separate local stdio server for the same tools.

`npm run eval:llm` scores the optional Gemini co-pilot. It reads `GEMINI_API_KEY` from the environment and skips with a message if that variable is missing. It is not part of the Pages workflow. `VITE_GEMINI_API_KEY` is for `vite` dev only and is not baked into `npm run build`. Model mode uses Gemini 3.5 Flash Lite. The id is `GEMINI_MODEL` in `src/copilot/gemini.ts`. New API keys get a 404 on `gemini-2.5-flash`, so change that constant to swap the model. The recorded run is in [docs/EVALS.md](docs/EVALS.md): tool selection 77.8%, arguments 74.1%, no false success 100%, confirmation before write 100%, p50 5.2s, p95 10.6s.

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Co-pilot](docs/COPILOT.md)
- [Evals](docs/EVALS.md)
- [Data model](docs/DATA_MODEL.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Build log](docs/BUILD_LOG.md)
- [PRD](docs/PRD.md)
- [User guide](docs/USER_GUIDE.md)
- [Frozen spec](docs/spec-v3.1.md)
