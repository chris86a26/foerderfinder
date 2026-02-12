const express = require('express');
const path = require('path');
const rateLimit = require('express-rate-limit');
const config = require('./config/sources.json');

const app = express();
const PORT = process.env.PORT || 3000;

// --- Security: Request size limits ---
app.use(express.json({ limit: '50kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));

// --- Security: Rate limiting on /api/* ---
const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Zu viele Anfragen. Bitte warten Sie eine Minute.' }
});
app.use('/api', apiLimiter);

// --- Security: Basic security headers ---
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// --- Static files (frontend) ---
app.use(express.static(path.join(__dirname, '..', 'client')));

// --- Health check ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// --- API routes ---
app.use('/api/search', require('./routes/search'));
app.use('/api/datasets', require('./routes/datasets'));
app.use('/api/draft', require('./routes/draft'));

// --- Fallback: serve index.html for SPA-like behavior ---
app.get('{*path}', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

// --- Start ---
app.listen(PORT, () => {
  console.log(`Förderfinder MVP running at http://localhost:${PORT}`);
  console.log(`API: http://localhost:${PORT}/api/health`);
});
