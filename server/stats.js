const express = require('express');
const router = express.Router();
const db = require('./database');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('./auth');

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

router.get('/overview', auth, (req, res) => {
  try {
    const activeDeals = db
      .prepare("SELECT COUNT(*) as count FROM deals WHERE user_id = ? AND status = 'active'")
      .get(req.userId).count;

    // Total clicks for the user's deals
    const totalClicks = db.prepare(`
      SELECT COUNT(*) as count 
      FROM clicks 
      JOIN deals ON clicks.deal_id = deals.id 
      WHERE deals.user_id = ?
    `).get(req.userId).count;

    // Clicks per platform
    const platformClicks = db.prepare(`
      SELECT platform, COUNT(*) as count 
      FROM clicks 
      JOIN deals ON clicks.deal_id = deals.id 
      WHERE deals.user_id = ?
      GROUP BY platform
    `).all(req.userId);

    // Recent activity
    const recentActivity = db.prepare(`
      SELECT 'deal' as type, description as title, created_at as timestamp 
      FROM deals WHERE user_id = ? 
      ORDER BY created_at DESC LIMIT 5
    `).all(req.userId);

    const offerStats = db.prepare(`
      SELECT
        COUNT(*) as offersTotal,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as offersActive
      FROM casino_offers
      WHERE user_id = ?
    `).get(req.userId) || { offersTotal: 0, offersActive: 0 };

    const offerClicks = db.prepare(`
      SELECT
        COUNT(*) as clicks,
        COUNT(DISTINCT session_key) as uniqueClicks,
        MAX(created_at) as lastActivity
      FROM offer_clicks
      WHERE user_id = ?
    `).get(req.userId) || { clicks: 0, uniqueClicks: 0, lastActivity: null };

    res.json({
      activeDeals,
      totalClicks,
      platformClicks,
      recentActivity,
      offersTotal: offerStats.offersTotal || 0,
      offersActive: offerStats.offersActive || 0,
      offerClicks: offerClicks.clicks || 0,
      uniqueOfferClicks: offerClicks.uniqueClicks || 0,
      lastOfferActivity: offerClicks.lastActivity || null
    });
  } catch (error) {
    console.error('Failed to fetch stats overview:', error.message);
    res.status(500).json({ error: 'Failed to load stats overview' });
  }
});

module.exports = router;
