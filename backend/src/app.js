// ============================================================================
// EXPRESS APP CONFIGURATION
// ============================================================================
// This file wires up global middleware and routes, but does NOT start the
// server — that happens in server.js, where we also attach Socket.io to the
// same underlying HTTP server. Keeping app.js separate from server.js makes
// it possible to import `app` in tests without actually binding a port.
// ============================================================================

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const app = express();

// --- Security & parsing middleware ---------------------------------------

// helmet: sets a batch of protective HTTP headers (X-Content-Type-Options,
// X-Frame-Options, etc.) — cheap insurance against a class of common attacks.
app.use(helmet());

// cors: only allow the frontend origin to call this API with credentials.
app.use(
  cors({
    origin: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000',
    credentials: true,
  })
);

// morgan: logs every incoming request (method, path, status, response time).
// 'dev' format is concise and colorized — good for local development.
app.use(morgan('dev'));

// Parse incoming JSON bodies (req.body)
app.use(express.json());

// Render terminates HTTPS at its reverse proxy.
if (process.env.RENDER === 'true') app.set('trust proxy', 1);

if (process.env.SERVE_FRONTEND === 'true') {
  const path = require('node:path');
  const dist = path.resolve(__dirname, '../../frontend/dist');
  app.use(express.static(dist));
  app.get(/^\/(?!api(?:\/|$)|health(?:\/|$)|socket\.io(?:\/|$)|assets\/).*/, (req, res, next) => {
    if (!req.accepts('html')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

// --- Rate limiting ----------------------------------------------------------
// Why: without this, a single client (or bug in a frontend retry loop) could
// hammer the bid endpoint hundreds of times a second. This caps each IP to a
// sane number of requests per window across the whole API.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,            // 100 requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(apiLimiter);

// --- Routes -----------------------------------------------------------------
// Mounted here as we build them out. Each router file owns one resource.
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/auctions', require('./routes/auctionRoutes'));
// Bid routes are nested inside auctionRoutes.js (/api/auctions/:id/bid, /:id/bids)

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// --- 404 handler -------------------------------------------------------------
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// --- Centralized error handler ------------------------------------------
// Any route that calls next(err) — or throws inside an async wrapper — lands
// here. Keeping this in one place means every error response has the same
// shape, and stack traces never leak to the client in production.
app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.status || 500;
  res.status(status).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
  });
});

module.exports = app;
