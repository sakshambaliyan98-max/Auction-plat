// ============================================================================
// SERVER ENTRY POINT
// ============================================================================
// Why Socket.io attaches to an http.Server instead of the Express app object:
// Socket.io needs to hijack the raw HTTP upgrade request to establish a
// WebSocket connection. Express apps are just request handlers -- they don't
// expose that. So we create ONE http.Server, hand it to Express (for normal
// HTTP routes) AND to Socket.io (for the WebSocket upgrade), and they coexist
// on the same port.
//
// Why we connect to MongoDB before calling server.listen():
// If the DB connection fails, we want the process to fail fast at startup
// with a clear error instead of accepting traffic it can't actually serve.
// ============================================================================

require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { connectDB } = require('./src/config/db');
const app = require('./src/app');

const PORT = process.env.PORT || 5000;

async function start() {
  await connectDB();

  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:3000',
      credentials: true,
    },
  });

  // Make io reachable from anywhere that has `req` (e.g. bidController, which
  // needs to broadcast highestBidUpdated right after committing a bid).
  app.set('io', io);

  const { registerAuctionSocketHandlers } = require('./src/sockets/auctionSocket');
  const stopClock = registerAuctionSocketHandlers(io);
  server.once("close", stopClock);

  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
