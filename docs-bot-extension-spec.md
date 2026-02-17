# Browser Extension Spec (Bot Automation)

## Transport
- Endpoint: `POST /api/bot/events/ingest`
- Auth: `x-bot-token: <per-user-ingest-token>`
- Required fields: `event_type`, `payload`, `nonce`, `timestamp`
- Optional: `source` (`extension|overlay|webhook`), `event_uid`

## Event Types
- `SLOT_CHANGED`, `SESSION_STARTED`, `SESSION_ENDED`
- `BONUS_PURCHASED`, `BONUS_OPENED`, `BONUS_RESULTED`
- `OFFER_CLICKED`, `OFFER_ACTIVATED`, `OFFER_DEACTIVATED`
- `THEME_CHANGED`, `MOD_ACTION`

## Detection Strategy (Primary)
- URL matching:
  - `/game/`, `/slot/`, `/bonus-buy/`, `/feature-spin/`
- DOM extraction (examples):
  - Slot name: `[data-slot-name]`, `.game-title`
  - RTP: `.rtp-value`
  - Volatility: `.volatility-badge`
  - Max-win: `.maxwin`
- Provider fingerprinting:
  - host + key DOM nodes for `pragmatic`, `hacksaw`, `nolimit`, `netent`

## Fallback Strategy
- If confidence `< 0.7`:
  - show extension confirm UI (`Confirm Slot Name`)
  - send event with `uncertain: true` or low `confidence`
  - backend routes it to moderator queue

## Event Emission Rules
- Slot view changed => `SLOT_CHANGED`
- Stream start/stop controls => `SESSION_STARTED`/`SESSION_ENDED`
- Bonus buy/open/result DOM transitions => corresponding `BONUS_*`
- Offer interactions from widgets/overlay => `OFFER_*`
- Theme controls update => `THEME_CHANGED`

## Security / Integrity
- Nonce must be unique per user
- Timestamp drift max 5 minutes
- Replay protected by DB unique constraints
- Rate limit enforced server-side (events/minute)
