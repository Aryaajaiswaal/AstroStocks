# AstroStocks

AstroStocks is a live Indian stock-comparison workspace that combines current NSE market quotes with a personalized Vedic astrology and numerology simulation. Market data stays distinguishable from belief-based interpretation, so users can compare both without confusing one for the other.

## Screenshots

### Research Dashboard

![AstroStocks research dashboard](docs/dashboard.png)

### Live Stock Comparison

![AstroStocks live stock comparison](docs/live-comparison.png)

### Kundli Calculator

![AstroStocks Kundli calculator](docs/kundli.png)

## Product routes

- `/` — research dashboard with live quotes, quantitative evidence, data provenance, and explicit coverage gaps
- `/markets` — live multi-stock comparison with polling, charts, market stats, and a separately identified Vedic lens
- `/research` — AI research workspace using the current backend research tools
- `/kundli` — Swiss Ephemeris Kundli with an interactive twelve-house North Indian chart, Navagraha placements, current transits, and numerology
- `/watchlist` — supported NSE stock list saved in this browser
- `/observatory` — original cinematic observatory experience

The dashboard, market comparison, Kundli calculations, and research agent are connected to the existing backend services. Fundamental filings and earnings-calendar coverage are not yet integrated; the dashboard labels this gap and does not infer a BUY/HOLD/AVOID verdict from incomplete data. Vedic outputs are belief-based and remain separate from empirical market evidence.

## Run locally

```bash
pnpm install --frozen-lockfile
pnpm dev
```

`pnpm dev` starts the web app and the Python research engine together. It uses the project `.venv` when available, or the system Python otherwise. The web server listens on `PORT` (default `3000`) and serves the Vite client in development. Set `ASTRO_ENGINE_AUTOSTART=false` if you manage the engine separately; in that case, run `pnpm dev:engine` in another terminal.

To install the sidecar dependencies when setting up a fresh checkout:

```bash
python3 -m pip install -r research_engine/requirements.txt
pnpm dev:engine
```

The Express layer proxies `/api/analysis/personalized` to `ASTRO_ENGINE_URL` (default `http://127.0.0.1:8001`). The engine uses Swiss Ephemeris for Lahiri sidereal planetary positions, ascendant/houses, nakshatra, Vimshottari dasha, selectable Pythagorean or Chaldean name numerology, configured stock reference profiles, and a versioned personal-alignment calculation. The Kundli endpoint returns all twelve house cusps, all nine Navagrahas, and timestamped current transit positions; the profile page renders those returned values in an interactive North Indian chart and transit table. Placidus houses use an explicit Whole Sign fallback when needed; if both fail, the engine returns an error rather than empty/fabricated houses. Birth timestamps in the future and nonexistent or ambiguous daylight-saving local times are rejected.

Stock reference records do not contain verified listing times. The engine therefore identifies its noon chart as a date-only snapshot, excludes stock Moon/nakshatra and houses from scored alignment, and excludes Sun-dependent components when the reference date crosses a solar-sign boundary. Remaining alignment weights are renormalized, availability and limitations are returned, and the result remains belief-based.

### Groq LLM configuration

The server-side AstroStocks research brief uses Groq's OpenAI-compatible chat-completions API. Copy `.env.example` to `.env`, set `GROQ_API_KEY` from the Groq console, then restart the application server. `GROQ_MODEL` is optional and defaults to `openai/gpt-oss-20b`, which supports the strict structured outputs used for agent planning and synthesis. Groq's free developer access is rate-limited and model limits vary by account; check the current Groq console limits. `.env` is ignored by Git; never commit or paste API keys into source files, browser code, or chat. Without the key, `POST /api/agent/research` returns HTTP 503 while preserving deterministic engine research.

## Validate and build

```bash
pnpm check
pnpm test
pnpm build
pnpm start
```

The production build emits `dist/index.js` and `dist/public/`. `pnpm start` runs the built app in production mode when `NODE_ENV` is unset; set `PORT` in your shell to change the default port. `/api/health` is the unauthenticated container health endpoint.

### Production container

Build and run the production image with Docker:

```bash
docker build -t astrostocks .
docker run --rm -p 3000:3000 --env-file .env astrostocks
```

Set the required provider and platform environment variables in `.env` before running the container. The image includes the built application, production Node dependencies, and the research engine; build tools, tests, and documentation stay out of the runtime image. The container health check uses `/api/ready` and waits for both services.

Copy `.env.example` to `.env` and set `GROQ_API_KEY` to enable AI research briefs. The core dashboard and deterministic research engine start without it. Configure `MANUS_PROJECT_ID`, `MANUS_JWT_SECRET`, `MANUS_OAUTH_API_URL`, and `DATABASE_URL` only when enabling the managed OAuth/database integration. Never commit `.env`; rotate any key that has been shared or exposed.

GitHub Actions runs the typecheck, application tests, production build, and Python engine tests for pushes and pull requests. GitHub stores this source code and runs CI; it does not host this full-stack Node/Python app as a live website. The included [`render.yaml`](./render.yaml) configures a no-cost Render demo. Render's free service tier sleeps when idle, has 512 MB of memory, and is not intended for production; use a paid instance for a reliable public deployment. Configure provider keys as Render environment secrets, never in the Blueprint or repository. Set `ASTRO_ENGINE_URL` only when running the research engine as a separate service.

## Agentic research loop

The home workspace includes an AstroStocks Agent. Each run follows an explicit loop: **plan the request → fetch live NSE quotes → load the user's Kundli context when requested → synthesize an action-neutral research brief**. The UI supports follow-up turns within the active stock basket, exposes the executed tool trace, confidence, watchlist reasoning, next research steps, and guardrails. Conversation history is bounded, treated as untrusted intent context, and never accepted as evidence; the model receives only derived Kundli facts, not the saved raw birth profile. The agent does not place orders or call broker APIs.

The agent endpoint is `POST /api/agent/research` and accepts `{ prompt, symbols, profile, conversation? }`, where conversation history is limited to the latest eight exchanges (16 messages, up to 500 characters each). It uses Groq server-side; credentials never reach the browser. If the provider is unavailable, the endpoint returns a degraded status while preserving deterministic backend research where available.

## Quantitative technical layer

The live comparison now retains six months of Yahoo Finance OHLCV history and exposes `GET /api/analysis/technical?symbol=TCS`. The research engine calculates versioned SMA/EMA, RSI, MACD, Bollinger Bands, ATR, annualized volatility, 20-day momentum, drawdown, and relative volume (latest session compared with the preceding 20 sessions). It returns an explainable positive/neutral/negative/insufficient-evidence signal with confidence, data-point count, evidence, limitations, and provenance. Short or incomplete histories are explicitly marked insufficient rather than forced into a directional signal.

`GET /api/analysis/ml?symbol=TCS` runs a regularized logistic baseline built from deterministic features. It sanitizes and chronologically orders candles before feature generation and model fitting, uses expanding-window walk-forward validation, and reports accuracy and Brier score alongside a majority-rate benchmark calculated only from each fold's training data. It returns a next-session probability only when the history and validation sample are sufficient. `expected_return_proxy` is a transformed probability margin, not a return-magnitude estimate; reported confidence is heuristic and not calibrated. This is a research diagnostic—not a price target, guaranteed forecast, or trading instruction—and the agent receives the structured result with those limits intact.

The research agent orchestration is implemented as a LangGraph.js state graph with explicit input preparation, planning, evidence collection, and synthesis nodes. It retains the deterministic evidence pipeline and returns available engine evidence when Groq is not configured or unavailable.

The news seam is `GET /api/analysis/news?symbol=TCS`. It retrieves recent Google News RSS results, retains each headline's publisher, source URL, article URL, and publication timestamp, then applies a versioned deterministic headline lexicon. It reports positive/mixed/negative/no-signal, coverage count, agreement, confidence, and limitations; duplicate, stale, future-dated, and unparseable headlines are excluded from scoring. It does not claim to verify article truth, understand full article context, or replace primary-source review.

The fusion seam is `POST /api/analysis/fusion` with a symbol and optional Kundli profile. It normalizes live market movement, technical score, walk-forward ML probability, and source-attributed news sentiment into one empirical quantitative consensus with per-component weights, contributions, availability, confidence, and limitations. Components without a score or with zero confidence are excluded and the remaining weights are renormalized. The Vedic/Kundli result is returned as a separate belief-based overlay and is explicitly excluded from the empirical score; the product does not present a blended astrology score as a scientifically validated market prediction.

## Database and auth

The managed Express/tRPC/Drizzle runtime is retained for production integrations, OAuth sessions, and future persisted AstroStocks profiles. Live quote data is fetched server-side from Yahoo Finance chart data for supported NSE symbols and cached for 45 seconds. Apply checked-in migrations with `pnpm db:migrate` when a database is configured.

The current hybrid deployment keeps the React/Express shell and runs `research_engine/` as a separately deployable FastAPI service. Set `ASTRO_ENGINE_URL` in the application environment to its private service URL; do not expose birth data or Swiss Ephemeris internals to the browser directly.

## Safety and research scope

Astrology and numerology outputs are belief-based simulations and are not scientifically validated market predictors. AstroStocks does not execute trades, guarantee returns, or provide individualized investment advice. Market feeds can be delayed, interrupted, or inaccurate; verify data before making any decision. LLMs explain structured engine outputs; they do not calculate planetary positions, Kundli facts, numerology, indicators, or alignment scores.
