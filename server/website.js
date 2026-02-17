const express = require('express');
const router = express.Router();
const db = require('./database');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./auth');
const overlayHub = require('./overlayHub');

const toFlag = (value, fallback = 0) => {
  if (value === undefined || value === null) return fallback ? 1 : 0;
  return value ? 1 : 0;
};

const parseJsonSafe = (value, fallback) => {
  try {
    return value ? JSON.parse(value) : fallback;
  } catch (_) {
    return fallback;
  }
};

const auth = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
};

router.get('/', auth, (req, res) => {
  let config = db.prepare('SELECT * FROM websites WHERE user_id = ?').get(req.userId);
  if (!config) {
    const user = db.prepare('SELECT name FROM users WHERE id = ?').get(req.userId);
    const displayName = user?.name || 'Dealforge';
    db.prepare('INSERT INTO websites (user_id, display_name, is_active) VALUES (?, ?, 0)').run(req.userId, displayName);
    config = db.prepare('SELECT * FROM websites WHERE user_id = ?').get(req.userId);
  }

  config.sections = parseJsonSafe(config.sections, []);
  config.content_blocks = parseJsonSafe(config.content_blocks, []);
  config.section_styles = parseJsonSafe(config.section_styles, {});
  res.json(config);
});

router.put('/', auth, (req, res) => {
  const {
    main_color = '#3b82f6',
    accent_color = '#2563eb',
    background_color = '#F5F9FF',
    nav_color = '#FFFFFF',
    footer_color = '#0B0C10',
    background_type = 'color',
    background_image_url = null,
    background_video_url = null,
    enable_animations = 1,
    animation_preset = 'soft',
    section_styles = {},
    show_nav = 1,
    sections = ['deals', 'about', 'contact'],
    show_footer = 1,
    footer_text = '© Dealforge',
    display_name = 'Dealforge',
    about_text = 'Willkommen auf meiner Deal-Seite!',
    giveaway_text = 'Hier findest du aktuelle Giveaways und Teilnahmeinfos.',
    hunt_text = 'Hier laeuft die aktuelle Hunt mit allen wichtigen Details.',
    content_blocks = [],
    contact_email = null,
    show_deal_images = 1,
    is_active = 0
  } = req.body || {};

  db.prepare(`
    INSERT INTO websites (
      user_id, main_color, accent_color, background_color, nav_color, footer_color,
      background_type, background_image_url, background_video_url,
      enable_animations, animation_preset, section_styles,
      show_nav, sections, show_footer,
      footer_text, display_name, about_text, giveaway_text, hunt_text, content_blocks,
      contact_email, show_deal_images, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      main_color = excluded.main_color,
      accent_color = excluded.accent_color,
      background_color = excluded.background_color,
      nav_color = excluded.nav_color,
      footer_color = excluded.footer_color,
      background_type = excluded.background_type,
      background_image_url = excluded.background_image_url,
      background_video_url = excluded.background_video_url,
      enable_animations = excluded.enable_animations,
      animation_preset = excluded.animation_preset,
      section_styles = excluded.section_styles,
      show_nav = excluded.show_nav,
      sections = excluded.sections,
      show_footer = excluded.show_footer,
      footer_text = excluded.footer_text,
      display_name = excluded.display_name,
      about_text = excluded.about_text,
      giveaway_text = excluded.giveaway_text,
      hunt_text = excluded.hunt_text,
      content_blocks = excluded.content_blocks,
      contact_email = excluded.contact_email,
      show_deal_images = excluded.show_deal_images,
      is_active = excluded.is_active
  `).run(
    req.userId,
    main_color,
    accent_color,
    background_color,
    nav_color,
    footer_color,
    background_type,
    background_image_url,
    background_video_url,
    toFlag(enable_animations, 1),
    animation_preset,
    JSON.stringify(section_styles || {}),
    toFlag(show_nav, 1),
    JSON.stringify(sections || []),
    toFlag(show_footer, 1),
    footer_text,
    display_name,
    about_text,
    giveaway_text,
    hunt_text,
    JSON.stringify(content_blocks || []),
    contact_email,
    toFlag(show_deal_images, 1),
    toFlag(is_active, 0)
  );

  overlayHub.emitSnapshot(req.userId, 'website_updated');
  res.json({ message: 'Updated' });
});

router.get('/public/:userId', (req, res) => {
  try {
    const config = db.prepare('SELECT * FROM websites WHERE user_id = ? AND is_active = 1').get(req.params.userId);
    if (!config) return res.status(404).json({ error: 'Website not found or inactive' });

    const deals = db.prepare("SELECT * FROM deals WHERE user_id = ? AND status = 'active'").all(req.params.userId);

    config.sections = parseJsonSafe(config.sections, []);
    config.content_blocks = parseJsonSafe(config.content_blocks, []);
    config.section_styles = parseJsonSafe(config.section_styles, {});
    res.json({ config, deals });
  } catch (error) {
    console.error('Failed to load public website:', error.message);
    res.status(500).json({ error: 'Failed to load website' });
  }
});

module.exports = router;
