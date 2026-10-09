# AstroStocks

AstroStocks is a live Indian stock-comparison workspace that combines current NSE market quotes with a personalized Vedic astrology and numerology simulation. Market data stays distinguishable from belief-based interpretation, so users can compare both without confusing one for the other.

## Product routes

- `/` — cinematic Navagraha observatory with a scroll-led research story and backend-derived stock analysis
- `/compare` — live multi-stock comparison with polling, charts, market stats, and Vedic alignment
- `/profile` — browser-stored birth profile and personal alignment simulation

## Run locally

```bash
pnpm install --frozen-lockfile
pnpm dev
```

The server listens on `PORT` (default `3000`) and serves the Vite client in development.

For the real deterministic Vedic vertical slice, install the sidecar dependencies and run the research engine in a second process:

```bash
python3 -m pip install -r research_engine/requirements.txt
pnpm dev:engine
```

The Express layer proxies `/api/analysis/personalized` to `ASTRO_ENGINE_URL` (default `http://127.0.0.1:8001`). The engine uses Swiss Ephemeris for sidereal planetary positions, ascendant/houses, nakshatra, Vimshottari dasha, selectable Pythagorean or Chaldean name numerology, configured stock reference profiles, and a versioned personal-alignment calculation. Placidus houses use an explicit Whole Sign fallback when needed; if both fail, the engine returns an error rather than empty/fabricated houses. Birth timestamps in the future and nonexistent daylight-saving local times are rejected.

Stock reference records do not contain verified listing times. The engine therefore identifies its noon chart as a date-only snapshot, excludes stock Moon/nakshatra and houses from scored alignment, and excludes Sun-dependent components when the reference date crosses a solar-sign boundary. Remaining alignment weights are renormalized, availability and limitations are returned, and the result remains belief-based.

### Managed LLM configuration

The server-side AstroStocks research brief requires `MANUS_API_URL` and `MANUS_API_KEY`. Copy `.env.example` to `.env`, set both values from an OpenAI-compatible chat-completions provider, then restart the application server. `MANUS_API_URL` is the API host/base: the application appends `/v1/chat/completions` and requests `gpt-5-mini`. Do not include that path in the variable itself. `.env` is ignored by Git; never commit or paste API keys into source files, browser code, or chat. Without these values, `POST /api/agent/research` returns HTTP 503 with the missing server setting.

## Validate and build

```bash
pnpm check
pnpm test
pnpm build
NODE_ENV=production PORT=3000 pnpm start
```

The production build emits `dist/index.js` and `dist/public/`. `/api/health` is the unauthenticated container health endpoint.

## Agentic research loop

The home workspace includes an AstroStocks Agent. Each run follows an explicit loop: **plan the request → fetch live NSE quotes → load the user's Kundli context when requested → synthesize an action-neutral research brief**. The UI supports follow-up turns within the active stock basket, exposes the executed tool trace, confidence, watchlist reasoning, next research steps, and guardrails. Conversation history is bounded, treated as untrusted intent context, and never accepted as evidence; the model receives only derived Kundli facts, not the saved raw birth profile. The agent does not place orders or call broker APIs.

The agent endpoint is `POST /api/agent/research` and accepts `{ prompt, symbols, profile, conversation? }`, where conversation history is limited to the latest eight exchanges (16 messages, up to 500 characters each). It uses the managed built-in LLM server-side; credentials never reach the browser. If the provider is unavailable, the endpoint returns a degraded status while preserving deterministic backend research where available.

## Quantitative technical layer

The live comparison now retains six months of Yahoo Finance OHLCV history and exposes `GET /api/analysis/technical?symbol=TCS`. The research engine calculates versioned SMA/EMA, RSI, MACD, Bollinger Bands, ATR, annualized volatility, 20-day momentum, drawdown, and volume ratio features. It returns an explainable positive/neutral/negative/insufficient-evidence signal with confidence, data-point count, evidence, limitations, and provenance. Short or incomplete histories are explicitly marked insufficient rather than forced into a directional signal.

The next quantitative seam is `GET /api/analysis/ml?symbol=TCS`: a regularized logistic baseline built from those deterministic features. It sanitizes and chronologically orders candles before feature generation and model fitting, uses expanding-window walk-forward validation, reports validation accuracy and Brier score, and returns a next-session probability only when the history and validation sample are sufficient. `expected_return_proxy` is a transformed probability margin, not a return-magnitude estimate; reported confidence is heuristic and not calibrated. This is a research diagnostic—not a price target, guaranteed forecast, or trading instruction—and the agent receives the structured result with those limits intact.

The news seam is `GET /api/analysis/news?symbol=TCS`. It retrieves recent Google News RSS results, retains each headline's publisher, source URL, article URL, and publication timestamp, then applies a versioned deterministic headline lexicon. It reports positive/mixed/negative/no-signal, coverage count, agreement, confidence, and limitations. It does not claim to verify article truth, understand full article context, or replace primary-source review.

The fusion seam is `POST /api/analysis/fusion` with a symbol and optional Kundli profile. It normalizes live market movement, technical score, walk-forward ML probability, and source-attributed news sentiment into one empirical quantitative consensus with per-component weights, contributions, availability, confidence, and limitations. The Vedic/Kundli result is returned as a separate belief-based overlay and is explicitly excluded from the empirical score; the product does not present a blended astrology score as a scientifically validated market prediction.

## Database and auth

The managed Express/tRPC/Drizzle runtime is retained for production integrations, OAuth sessions, and future persisted AstroStocks profiles. Live quote data is fetched server-side from Yahoo Finance chart data for supported NSE symbols and cached for 45 seconds. Apply checked-in migrations with `pnpm db:migrate` when a database is configured.

The current hybrid deployment keeps the React/Express shell and runs `research_engine/` as a separately deployable FastAPI service. Set `ASTRO_ENGINE_URL` in the application environment to its private service URL; do not expose birth data or Swiss Ephemeris internals to the browser directly.

## Safety and research scope

Astrology and numerology outputs are belief-based simulations and are not scientifically validated market predictors. AstroStocks does not execute trades, guarantee returns, or provide individualized investment advice. Market feeds can be delayed, interrupted, or inaccurate; verify data before making any decision. LLMs explain structured engine outputs; they do not calculate planetary positions, Kundli facts, numerology, indicators, or alignment scores.
