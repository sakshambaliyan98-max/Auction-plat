// ============================================================================
// SOCKET.IO EVENT LAYER
// ============================================================================
// ROOM STRATEGY:
//   Each auction gets its own room: `auction_${id}`. A client joins that room
//   when viewing an auction's detail page and leaves when navigating away.
//   Broadcasting to a room (io.to(room).emit(...)) means only clients
//   actually watching THIS auction receive updates -- not every connected
//   user on the whole platform. This is what makes it scale: 10,000 users
//   spread across 500 live auctions only ever receive traffic for the one
//   room they're in.
//
// EVENT FLOW (client <-> server):
//   1. Client connects                         -> 'connection'
//   2. Client opens an auction page             -> emits 'joinAuction' {auctionId}
//   3. Server adds socket to room               -> socket.join(`auction_${id}`)
//   4. Any bid placed (via REST, bidController) -> server emits 'highestBidUpdated' to room
//   5. Server's timer loop                      -> emits 'timerUpdate' to room every second
//   6. Auction end time reached                 -> server emits 'auctionEnded' + 'winnerDeclared'
//   7. Client leaves the page                   -> emits 'leaveAuction' {auctionId}
//   8. Client disconnects                       -> 'disconnect' (room membership cleaned up automatically)
//
// WHY THE TIMER LIVES ON THE SERVER, NOT THE CLIENT:
//   If each client just ran its own local countdown from an initial value,
//   clients that join late, reconnect, or have clock drift would all show
//   slightly different times. The server is the single source of truth: it
//   computes remaining time from `end_time` (a fixed DB timestamp) on every
//   tick and broadcasts it, so every client -- even one that just reconnected
//   after a dropped connection -- is synchronized to the same authoritative
//   countdown on its very next 'timerUpdate' event.
//
// auctionId here is a Mongo ObjectId hex string (not a numeric SQL serial
// id), but it's used purely as an opaque room-name/lookup key throughout, so
// nothing else in this file changes shape from the old version.
// ============================================================================

const mongoose = require('mongoose');
const Auction = require('../models/Auction');

// Tracks which auction IDs currently have an active setInterval, so we don't
// spin up duplicate timers if this module's init function is called more than
// once (e.g. in tests) or an auction is joined by many clients.
const activeTimers = new Map();

function registerAuctionSocketHandlers(io) {
  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    socket.on('joinAuction', ({ auctionId }) => {
      socket.join(`auction_${auctionId}`);
      ensureTimerRunning(io, auctionId);
    });

    socket.on('leaveAuction', ({ auctionId }) => {
      socket.leave(`auction_${auctionId}`);
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
      // No manual room cleanup needed -- Socket.io removes disconnected
      // sockets from all rooms automatically.
    });
  });
}

// ----------------------------------------------------------------------------
// Starts a 1-second interval broadcasting the remaining time for an auction,
// and automatically closes the auction + declares a winner when time runs out.
// Only one timer per auction ID runs regardless of how many clients join.
// ----------------------------------------------------------------------------
function ensureTimerRunning(io, auctionId) {
  if (activeTimers.has(auctionId)) return;
  if (!mongoose.Types.ObjectId.isValid(auctionId)) return;

  const interval = setInterval(async () => {
    const auction = await Auction.findById(auctionId).select(
      'status start_time end_time current_highest_bid current_highest_bidder_id'
    );

    if (!auction) {
      clearInterval(interval);
      activeTimers.delete(auctionId);
      return;
    }

    // Flip upcoming -> live once start_time passes, so bids are accepted
    // (placeBid checks status === 'live') and clients see it happen without
    // a page refresh.
    if (auction.status === 'upcoming' && Date.now() >= auction.start_time.getTime()) {
      await Auction.updateOne({ _id: auctionId }, { $set: { status: 'live' } });
      auction.status = 'live';
      io.to(`auction_${auctionId}`).emit('auctionStarted', { auctionId: String(auctionId) });
    }

    const remainingMs = auction.end_time.getTime() - Date.now();

    if (remainingMs <= 0 && auction.status !== 'ended') {
      // Auction just closed -- flip status, announce the winner, stop the timer.
      await Auction.updateOne({ _id: auctionId }, { $set: { status: 'ended' } });

      io.to(`auction_${auctionId}`).emit('auctionEnded', { auctionId: String(auctionId) });
      io.to(`auction_${auctionId}`).emit('winnerDeclared', {
        auctionId: String(auctionId),
        winnerId: auction.current_highest_bidder_id ? String(auction.current_highest_bidder_id) : null,
        winningBid: auction.current_highest_bid,
      });

      clearInterval(interval);
      activeTimers.delete(auctionId);
      return;
    }

    io.to(`auction_${auctionId}`).emit('timerUpdate', {
      auctionId: String(auctionId),
      remainingMs: Math.max(remainingMs, 0),
    });
  }, 1000);

  activeTimers.set(auctionId, interval);
}

module.exports = { registerAuctionSocketHandlers };
