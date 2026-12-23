# Arch Build Engine

Turn 3D gray-box massing and site photos into photoreal architecture with **Nano Banana 3** (`gemini-nano-banana-3`). Restyle, relight from day to night across weather and seasons, renovate rooms and facades, swap materials, cut open floor by floor, and animate as a 2.5D camera move or construction timelapse.

## Two Modes Served Together

- **Play** (`/lab/`): Eight focused experiments, each opening on a pre-built working example — *3D to Reality*, *Build on My Lot*, *Inside the Building*, *Renovation*, *Material Swap*, *Day to Night*, *Living Photo*, and *Style Shuffle*.
- **Pro** (`/`): The full interactive 3D engine — massing editor, 24 architectural styles, site-photo camera matching, AI object-ID & depth layers (PSD / PNG / EXR export), relighting, floor-lift / dollhouse / whole-site cutaways, 2.5D motion & MP4 showcase reels, and renovation workflows.

Switch seamlessly between Play and Pro at any time using the header toggle; your active work carries over via browser-local project storage.

## Setup & Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
3. Run in development (unified Express + Vite server on port 3000):
   ```bash
   npm run dev
   ```
4. Build and run in production:
   ```bash
   npm run build
   npm start
   ```

## Architecture

- `server.ts` — Hardened Express backend serving `/api/*`, read-only curated starter assets at `/files/*`, and Pro (`/`) + Play (`/lab/`) via Vite middleware in dev or `dist/` in production.
- `server/nb3.ts` — Server-side Gemini API client targeting `gemini-nano-banana-3` with `x-goog-api-key` auth.
- `server/security.ts` — Origin allowlist, payload sanitizer, error hygiene, and per-IP rate limiter.
- `shared/presets.ts` — Shared styles, materials, lighting, and prompt templates.
- `src/` — React + Three.js Pro app and Play (`src/lab/`) app, with browser-local IndexedDB persistence for user projects and renders.
- `projects/` — Curated read-only starter projects and optimized example renders.
