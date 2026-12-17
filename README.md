# Astrologypt: Vedic Astrology Planner

This project adds a React entry point and a Node.js/Express API to the existing astrology planner. The planner is preserved in `public/horary_with_ai_chatbot.html`; the React page hosts it so its current charts and reports continue to work.

The primary birth-chart and matchmaking planetary-position/house calculations now call `POST /api/calculate`. The Node API uses the same Swiss Ephemeris WASM release as the original page. The API also returns derived planet details, divisional placements and Vimshottari periods. Existing report/chart rendering and supplementary KP Horary calculations still run in the planner page.

## Requirements

- Node.js 16.14 or newer
- npm

## Run locally

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:3001`. Express serves the React app, the existing planner and the API from the same origin.

## Configure the replaceable AI API

Set these values in `.env` on the server; do not put the key in React code or the HTML:

```dotenv
AI_API_URL=https://your-provider.example/v1/chat/completions
AI_API_KEY=your-server-side-key
AI_MODEL=your-model-name
```

The API expects an OpenAI Chat Completions-compatible request and a response with `choices[0].message.content`. Adapt `/api/astrology-chat` in `server.js` if your provider uses a different request/response format. The existing browser assistant sends its question, selected chart context and recent conversation to this route.

To enable location lookup, set `GEOCODE_API_KEY` in `.env`. Saved places and manually entered coordinates continue to work without it. API keys stay on the Node server.

Use `npm start` to run the same server in production. Set `PORT` in `.env` if port `3001` is already in use.

## Deploy the app with GitHub Pages

GitHub Pages serves only static files. Deploy the Node API separately; the Pages site uses it for chart calculations, AI chat and geocoding.

1. In Render, create a **Blueprint** from this repository. The included `render.yaml` deploys the Node API and restricts browser API access to `https://titankillerlevi.github.io`.
2. After Render deploys, copy the service's HTTPS origin (for example, `https://astrologypt-api.onrender.com`).
3. In the GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add `ASTROLOGY_API_BASE_URL` with that HTTPS origin. Do not include a trailing path or put API keys here.
4. Open **Settings → Pages** and set the source to **GitHub Actions**.
5. Push to `main`, or run the **Deploy GitHub Pages** workflow from the **Actions** tab. The Pages site will be published at `https://titankillerlevi.github.io/Astrologypt/`.
6. To enable AI chat or geocoding, set `AI_API_URL`, `AI_API_KEY`, `AI_MODEL`, and optionally `GEOCODE_API_KEY` in the Render service's environment settings. Never add provider keys to GitHub Pages or frontend code.

The Pages build intentionally fails until `ASTROLOGY_API_BASE_URL` is configured, preventing publication of a frontend that cannot reach its API.

## Tests

```powershell
npm test
```

## Swiss Ephemeris licensing

The project uses `swisseph-wasm` 0.1.0, matching the original CDN version. Review its GPL license and the Swiss Ephemeris licensing terms before distributing or using the application commercially.
