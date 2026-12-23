# AI Voice Receptionist demo

Interactive workflow demo for the **AI Voice Receptionist & Appointment Booking** service by [Pixel AI Solutions](https://pixelaisolutions.com).
It is linked from the Services page next to the overview video.

## What it shows

A sample call to a fictional clinic (Northwind Clinic). The receptionist:

- answers only from a short list of **approved information** (hours, location, services, change policy)
- **books into a calendar** and never double-books; a 60-minute visit needs two consecutive free slots
- never guesses prices, insurance or medical advice: those become a **callback**
- sends **urgent** calls to a person straight away, with no advice
- transfers to the front desk when open, and takes a callback when the office is closed (it can still book after hours)
- hands the team a **summary and transcript** at the end

## What it is not

Invented data and fixed rules: every word the receptionist says is approved text. AI (when a key is set) only helps understand what a visitor types or says. No phone line or real calendar is connected.

## The voices

Without any setup, calls are spoken by the voice built into the browser. For a better voice, record the guided calls once with ElevenLabs:

```sh
node scripts/make-voice.mjs          # shows how many characters are still to record; sends nothing
node scripts/make-voice.mjs --make   # records them into public/voice/
```

`--make` needs `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_RECEPTIONIST`, `ELEVENLABS_VOICE_CALLER_A` and `ELEVENLABS_VOICE_CALLER_B` in `.env.local` (git-ignored). The free ElevenLabs plan does not allow commercial use, so publish clips made on a paid plan. Visitors play the saved files, so they never use credits, and there is no public text-to-speech address to abuse.

## Run it

```sh
npm test        # engine tests (Node 20+)
npm start       # http://127.0.0.1:5180  (set PORT to change)
```

No dependencies and no build step. The site is the `public/` folder; `vercel.json` tells Vercel to serve it as plain static files (framework: none), so the Application Preset can stay on Other.

## Files

| File | Purpose |
| --- | --- |
| `public/engine.js` | The call logic: intents, approved information, calendar checks, summaries, guided scenarios |
| `public/app.js` | Connects the engine to the page |
| `public/index.html`, `public/styles.css` | The page, in the Pixel AI Solutions style |
| `tests/engine.test.mjs` | Checks booking, double-booking, no invented prices, urgent calls, after-hours behaviour |
| `scripts/dev-server.mjs` | Local preview server only |

## AI setup

Providers are tried in this order: Claude on AWS Bedrock, then OpenRouter, then Google Gemini. With none configured, the demo runs on its built-in rules.

Set these in Vercel (Project, Settings, Environment Variables), or in a git-ignored `.env.local` for `node scripts/dev-server.mjs` (run `npm install` first):

- `AWS_BEARER_TOKEN_BEDROCK` (a Bedrock API key), or `BEDROCK_AWS_ACCESS_KEY_ID` and `BEDROCK_AWS_SECRET_ACCESS_KEY` (Vercel reserves the plain `AWS_` names)
- optional: `BEDROCK_REGION` (default `us-east-1`), `BEDROCK_MODEL_ID` (default `global.anthropic.claude-opus-5-6`), `BEDROCK_EFFORT` (default `low`)
- `OPENROUTER_API_KEY` (optional `OPENROUTER_MODEL`)
- `GEMINI_API_KEY` (optional `GEMINI_MODEL`)

In the AWS console, enable access to the model. Claude Opus 5.6 also needs Bedrock data retention turned on (30 days); if you need zero retention, set `BEDROCK_MODEL_ID=global.anthropic.claude-opus-5-5`.

`AI_MOCK=1` runs with canned AI answers for testing. Redeploy after changing variables.

