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

router.get('/', auth, (req, res) => {
  const deals = db.prepare('SELECT * FROM deals WHERE user_id = ? ORDER BY created_at DESC').all(req.userId);
  deals.forEach(d => d.platforms = JSON.parse(d.platforms || '[]'));
  res.json(deals);
});

router.post('/', auth, (req, res) => {
  const { link, code, description, image, platforms } = req.body;
  const stmt = db.prepare('INSERT INTO deals (user_id, link, code, description, image, platforms) VALUES (?, ?, ?, ?, ?, ?)');
  const info = stmt.run(req.userId, link, code, description, image || null, JSON.stringify(platforms || []));
  res.json({ id: info.lastInsertRowid, link, code, description, image, platforms, status: 'active' });
});

router.put('/:id', auth, (req, res) => {
  const { link, code, description, image, status, platforms } = req.body;
  const stmt = db.prepare('UPDATE deals SET link = ?, code = ?, description = ?, image = ?, status = ?, platforms = ? WHERE id = ? AND user_id = ?');
  stmt.run(link, code, description, image, status, JSON.stringify(platforms || []), req.params.id, req.userId);
  res.json({ message: 'Updated' });
});

router.delete('/:id', auth, (req, res) => {
  const stmt = db.prepare('DELETE FROM deals WHERE id = ? AND user_id = ?');
  stmt.run(req.params.id, req.userId);
  res.json({ message: 'Deleted' });
});

module.exports = router;
