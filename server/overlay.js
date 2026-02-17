const express = require('express');
const path = require('path');
const crypto = require('crypto');
const db = require('./database');
const overlayHub = require('./overlayHub');

const router = express.Router();
const validTypes = new Set(['bonushunt', 'nowplaying', 'offers', 'wager', 'profitloss']);

const getTokenRecord = (token) => {
  if (!token) return null;
  return db.prepare('SELECT * FROM overlay_tokens WHERE token = ? AND revoked = 0').get(token);
};

const resolveSessionKey = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded) ? forwarded[0] : (forwarded ? String(forwarded).split(',')[0] : req.ip || 'unknown');
  const ua = req.headers['user-agent'] || '';
  return crypto.createHash('sha1').update(`${ip}|${ua}`).digest('hex');
};

const renderOverlayPage = (type, token) => `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Overlay ${type}</title>
    <style>
      :root {
        --fg: #f8fafc;
        --primary: #3b82f6;
        --accent: #22c55e;
        --panel: rgba(15,23,42,0.55);
        --font: inherit;
        --row-size: 13px;
        --title-size: 15px;
        --font-weight: 700;
      }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: transparent; overflow: hidden; }
      body { font-family: var(--font), sans-serif; color: var(--fg); }
      .wrap { width: 100%; height: 100%; padding: 12px; display: flex; align-items: flex-start; justify-content: flex-start; }
      .panel { background: var(--panel); backdrop-filter: blur(6px); border: 1px solid rgba(255,255,255,0.14); border-radius: 14px; padding: 12px; min-width: 260px; }
      .title { color: var(--primary); font-size: var(--title-size); font-weight: 800; margin-bottom: 8px; }
      .row { display: flex; justify-content: space-between; gap: 8px; font-size: var(--row-size); font-weight: var(--font-weight); padding: 4px 0; }
      .muted { opacity: 0.75; }
      .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
      .open { background: rgba(59,130,246,.25); color: #bfdbfe; }
      .active { background: rgba(16,185,129,.25); color: #a7f3d0; }
      .completed { background: rgba(148,163,184,.25); color: #e2e8f0; }
      .offer { display: block; text-decoration: none; color: inherit; border: 1px solid rgba(255,255,255,.14); border-radius: 10px; padding: 8px; margin-top: 6px; }
      .offer:hover { border-color: var(--accent); }
      .variant-compact .panel { padding: 8px; border-radius: 10px; min-width: 220px; }
      .variant-compact .title { margin-bottom: 4px; }
      .variant-compact .row { padding: 2px 0; }
      .variant-large .panel { padding: 16px; border-radius: 16px; min-width: 320px; }
      .variant-large .row { padding: 5px 0; }
    </style>
  </head>
  <body data-type="${type}" data-token="${token}">
    <div id="wrap" class="wrap medium">
      <div class="panel">
        <div id="content" class="muted">Warte auf Live-Daten ...</div>
      </div>
    </div>
    <script src="/overlay/client.js"></script>
  </body>
</html>`;

router.get('/client.js', (req, res) => {
  res.sendFile(path.join(__dirname, 'overlay-client.js'));
});

router.get('/events', (req, res) => {
  const token = String(req.query.token || '');
  const record = getTokenRecord(token);
  if (!record) return res.status(401).json({ error: 'Invalid or revoked token' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  res.write(': connected\n\n');
  overlayHub.subscribe(record.user_id, res);
  overlayHub.publish(record.user_id, 'snapshot', { reason: 'initial', state: overlayHub.buildOverlayState(record.user_id) });

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    overlayHub.unsubscribe(record.user_id, res);
  });
});

router.get('/offers/click/:offerId', (req, res) => {
  const token = String(req.query.token || '');
  const record = getTokenRecord(token);
  if (!record) return res.status(401).send('Invalid or revoked token');

  const offerId = Number(req.params.offerId);
  const offer = db.prepare('SELECT * FROM casino_offers WHERE id = ? AND user_id = ?').get(offerId, record.user_id);
  if (!offer || !offer.link || Number(offer.is_active) !== 1) {
    return res.status(404).send('Offer not available');
  }

  const forwarded = req.headers['x-forwarded-for'];
  const ip = Array.isArray(forwarded) ? forwarded[0] : (forwarded ? String(forwarded).split(',')[0] : req.ip || 'unknown');
  const userAgent = req.headers['user-agent'] || '';
  const sessionKey = resolveSessionKey(req);

  db.prepare('INSERT INTO offer_clicks (user_id, offer_id, session_key, ip, user_agent) VALUES (?, ?, ?, ?, ?)')
    .run(record.user_id, offerId, sessionKey, ip, userAgent);

  overlayHub.emitSnapshot(record.user_id, 'offer_click');
  res.redirect(302, offer.link);
});

router.get('/:type', (req, res) => {
  const rawType = req.params?.type;
  const type = String(rawType || '')
    .toLowerCase()
    .replace(/\/+$/, '')
    .trim();
  const token = String(req.query.token || '');
  if (!validTypes.has(type)) return res.status(404).send('Overlay not found');
  const record = getTokenRecord(token);
  if (!record) return res.status(401).send('Invalid or revoked token');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(renderOverlayPage(type, token));
});

module.exports = router;
