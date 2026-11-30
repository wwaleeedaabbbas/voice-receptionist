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

Fixed rules on invented data. There is no AI model, phone line, speech recognition, calendar integration or network call. Nothing leaves the browser.
A live version uses the client's own approved information, calendar and phone number.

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
