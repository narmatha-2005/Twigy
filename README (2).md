# Twiggy Genie: AI-Powered Food Ordering Assistant

**Live demo:** https://twigy.onrender.com

The app runs on a free Render instance. The first visit after a quiet period can take about a minute.

Twiggy Genie lets you discover dishes and order food by chatting in natural language, with diet, allergen and budget checks. Payments and deliveries are simulated.

## Test login

| Email | Password |
|---|---|
| `demo@twiggy.com` | `Demo1234` |

The free instance resets its data on restart. If this login fails, create a new account on the signup page.

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js, Express, TypeScript |
| AI | Google Gemini (function calling) |
| Tools | 8 MCP-style commerce tools |
| Storage | JSON files |
| Live updates | Server-Sent Events |

## Setup

Requires Node.js and npm.

```bash
git clone https://github.com/narmatha-2005/Twigy.git
cd Twigy
npm install --legacy-peer-deps
cp .env.example .env
npm run dev
```

Open http://localhost:3000.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes, for AI chat | Gemini API access |
| `JWT_SECRET` | Recommended | Signs login tokens (16+ characters) |
| `NODE_ENV` | In deployment | Set to `production` |
| `GOOGLE_CLIENT_ID` | No | Enables Google sign-in |

## Feature status

| Feature | Status |
|---|---|
| Email signup and login | Implemented |
| Google sign-in | Implemented, needs `GOOGLE_CLIENT_ID` |
| Password recovery | Partial: no email delivery, so it does not work in production |
| AI chat (multilingual, voice) | Implemented, needs `GEMINI_API_KEY` |
| Restaurant and menu discovery | Implemented |
| Cart, preview and confirmed ordering | Implemented |
| Payments | Simulated |
| Order tracking | Simulated |
| Group ordering by shared link | Implemented |
| Review and quality warnings | Implemented from dataset ratings (no text reviews) |

## MCP tools

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`

See [ARCHITECTURE.md](ARCHITECTURE.md) for the diagram, data model and trade-offs.

## AI usage log

| Tool | Used for |
|---|---|
| Google AI Studio | TODO: describe what you built with it |
| Claude | Drafting README.md and ARCHITECTURE.md, deployment guidance |
