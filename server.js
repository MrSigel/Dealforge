const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const auth = require('./server/auth');
const deals = require('./server/deals');
const website = require('./server/website');
const stats = require('./server/stats');
const bot = require('./server/bot');
const overlay = require('./server/overlay');
const { startBotWorker } = require('./server/botWorker');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: true, // Allow any origin for development to avoid port conflicts
  credentials: true
}));
app.use(express.json());
app.use(cookieParser());

// API Routes
app.use('/api/auth', auth.router);
app.use('/api/deals', deals);
app.use('/api/website', website);
app.use('/api/stats', stats);
app.use('/api/bot', bot);
app.use('/overlay', overlay);

// Middleware to serve static files from React build
app.use(express.static(path.join(__dirname, 'client', 'dist')));

// Serve the landing page for all other requests
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'client', 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on http://0.0.0.0:${PORT}`);
  startBotWorker();
}).on('error', (err) => {
  console.error('Server error:', err);
});
