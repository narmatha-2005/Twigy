# Twiggy Genie: Architecture

## Overview

Twiggy Genie is a single Node.js application. One Express server (`server.ts`, run with `tsx`) serves both the REST API and the React frontend (Vite middleware in development, the built `dist/` folder in production).

## Diagram

```mermaid
flowchart LR
  UI[React + Vite UI] -->|REST| API[Express server]
  API -->|SSE: order and group updates| UI
  EXT[External agent] -->|Bearer token, /api/mcp/rpc| API
  API --> AUTH[Auth: scrypt + signed JWT]
  API --> GENIE[Genie agent loop]
  GENIE <-->|function calling| GEMINI[Gemini API]
  GENIE --> TOOLS[8 MCP tools]
  API --> TOOLS
  TOOLS --> CATALOG[(Restaurant and dish JSON)]
  TOOLS --> STORE[(data/twiggy-store.json)]
  API --> GROUPS[(data/twiggy-groups.json)]
```

## Components

| Part | Files | Role |
|---|---|---|
| Frontend | `src/` | Login, discovery, chat, cart, payments, orders, group rooms, voice |
| API server | `server.ts` | Routes, origin check for cookie requests, static hosting |
| Auth | `server/auth.ts` | Password hashing, session and MCP tokens, Google sign-in check |
| AI agent | `server/genie.ts` | Prompt, language handling, tool loop (up to 6 rounds) |
| Tools | `server/mcpTools.ts` | Ordering logic and safety checks |
| Catalog | `server/catalog.ts` | Loads the dataset from `public/assets/aistudio/` |
| Storage | `server/store.ts`, `server/groupStore.ts` | JSON file persistence |

## MCP tools

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`

The chat agent and the `/api/mcp/*` endpoints use the same tool functions, so the same rules apply to both.

## Order flow

1. The user adds dishes to the cart.
2. `preview_order` checks open hours, diet and allergens, calculates the total and returns a short-lived `preview_id`.
3. The user confirms with "YES".
4. `place_order` rejects expired or used previews and changed carts. Orders above ₹2,000 need a second confirmation.
5. Order updates reach the UI through Server-Sent Events.

## Data model

| Entity | Main fields |
|---|---|
| UserProfile | id, email, passwordHash, city, dietaryPreference, allergens, defaultBudget |
| MenuItem | id, restaurantId, priceInr, vegType, jainFriendly, allergens, spiceLevel |
| UserCart | userId, items |
| OrderPreview | previewId, userId, cartHash, totalInr, expiresAt, consumed |
| Order | orderId, previewId, items, status, payment (simulated), courier |
| SavedPaymentMethod | userId, type, masked details, isDefault |
| GroupOrder | groupId, shareTokenHash, hostUserId, participants, status, expiresAt |
| GenieSession | userId, messages |

Order status: `placed → accepted → preparing → out_for_delivery → delivered`, or `cancelled`.

## Safety

- Restaurant text from the dataset is treated as untrusted data, to resist prompt injection.
- Order confirmation is enforced in server code, not only in the AI prompt.
- Diet and allergen rules are checked by the tools.

## Trade-offs and limits

| Choice | Benefit | Cost |
|---|---|---|
| JSON files instead of a database | No setup needed | Data is lost on hosts with temporary disks; only one server instance is possible |
| One server for UI and API | Simple deployment | The two cannot scale separately |
| SSE instead of WebSocket | Simple one-way live updates | No two-way channel |
| Simulated payments and couriers | Full demo flow without real services | Not usable for real orders |
| Random JWT secret when `JWT_SECRET` is unset | Runs without configuration | Everyone is logged out on restart |

Password recovery has no email delivery: the recovery code is shown only outside production.
