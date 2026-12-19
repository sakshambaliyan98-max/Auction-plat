// ============================================================================
// BID CONTROLLER -- race-condition-safe bid placement (MongoDB version)
// ============================================================================
// THE PROBLEM (same as ever):
//   User A bids 5000, User B bids 5100, both requests arrive at nearly the
//   same instant. Without protection, both could read the same stale
//   "current highest bid," both pass validation, and whichever write lands
//   last wins even if it wasn't actually the higher bid.
//
// THE OLD (Postgres) FIX -- SELECT ... FOR UPDATE:
//   Take a row-level lock on the auction row so a second transaction trying
//   to touch that row has to wait until the first COMMITs or ROLLBACKs.
//
// THE MONGODB FIX -- one atomic conditional update, wrapped in a transaction:
//   MongoDB doesn't have row locks, but every single-document write
//   (including findOneAndUpdate) is already atomic at the storage-engine
//   level: the filter is evaluated and the write applied as one indivisible
//   step, with no gap another request can slip into. So instead of "lock,
//   read, decide, write, unlock," we fold the read-and-decide logic directly
//   into the update's filter: "only apply this write if the document you're
//   about to touch RIGHT NOW still has a lower current_highest_bid than my
//   bid." If another bid won the race in between, the filter simply won't
//   match and the update returns null -- there's no window for both to
//   "succeed" against a stale value.
//
//   That one atomic update makes the *auction* side race-safe on its own,
//   with no lock and no waiting. The remaining gap is: we also need to
//   insert an immutable Bid record, and we want that insert to succeed
//   together with the auction update (or not at all) so the audit trail
//   never disagrees with the cached "current highest bid." That's a
//   multi-document guarantee, which is what the transaction (session) below
//   is for -- it does NOT do the race-safety (the atomic filter already
//   did), it just keeps "update auction" + "insert bid" as one all-or-
//   nothing unit.
//
// WHY THIS NEEDS A REPLICA SET:
//   Multi-document transactions are only supported when MongoDB runs as a
//   replica set (see backend/.env.example for local dev setup notes).
// ============================================================================

const mongoose = require('mongoose');
const Auction = require('../models/Auction');
const Bid = require('../models/Bid');
const asyncHandler = require('../utils/asyncHandler');

// ----------------------------------------------------------------------------
// POST /api/auctions/:id/bid  (protected)
// ----------------------------------------------------------------------------
const placeBid = asyncHandler(async (req, res) => {
  const auctionId = req.params.id;
  const bidderId = req.user.id;
  const amount = Number(req.body.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Bid amount must be positive' });
  }
  if (!mongoose.Types.ObjectId.isValid(auctionId)) {
    return res.status(404).json({ error: 'Auction not found' });
  }

  const session = await mongoose.startSession();

  let bid;

  try {
    await session.withTransaction(async () => {
      // Read a snapshot purely to produce a specific, helpful error message
      // (not found / not live / bid too low). This read plays NO part in
      // race protection -- that's entirely the atomic filter further down.
      const auction = await Auction.findById(auctionId).session(session);

      if (!auction) {
        throw Object.assign(new Error('Auction not found'), { status: 404 });
      }
      const now = new Date(); // refresh on every transaction retry
      if (auction.status !== 'live' || now < auction.start_time || now >= auction.end_time) {
        throw Object.assign(new Error('Auction is not currently accepting bids'), { status: 400 });
      }
      const currentFloor = auction.current_highest_bid ?? auction.starting_price;
      if (amount <= currentFloor) {
        throw Object.assign(
          new Error(`Bid must be higher than the current highest bid (${currentFloor})`),
          { status: 400 }
        );
      }

      // THE ATOMIC STEP -- this single conditional update is what actually
      // makes bid placement race-safe. It re-checks every condition against
      // whatever the TRUE current state is at the instant it runs, closing
      // the exact gap that caused the race in the old two-step read/write.
      const updatedAuction = await Auction.findOneAndUpdate(
        {
          _id: auctionId,
          status: 'live',
          // Recheck the deadline on MongoDB at the conditional write.
          $expr: { $and: [
            { $lte: ['$start_time', '$$NOW'] },
            { $gt: ['$end_time', '$$NOW'] },
          ] },
          $or: [
            { current_highest_bid: null, starting_price: { $lt: amount } },
            { current_highest_bid: { $lt: amount } },
          ],
        },
        { $set: { current_highest_bid: amount, current_highest_bidder_id: bidderId } },
        { new: true, session }
      );

      if (!updatedAuction) {
        // Someone else's bid committed between our read above and this
        // write -- the same outcome a pessimistic row lock would have
        // produced for the "loser," just detected atomically instead of by
        // waiting on a lock.
        throw Object.assign(
          new Error('Someone just placed a higher bid. Please refresh and try again.'),
          { status: 409 }
        );
      }

      // Insert the bid -- the immutable audit-trail record. Runs in the
      // same transaction as the update above, so a crash between the two
      // can never leave the cached "current highest bid" out of sync with
      // the audit trail.
      const created = await Bid.create(
        [{ auction_id: auctionId, bidder_id: bidderId, amount }],
        { session }
      );
      bid = created[0];
    });
  } finally {
    await session.endSession();
  }

  // Broadcast to everyone watching this auction in real time.
  // `io` is attached to the app in server.js via app.set('io', io).
  const io = req.app.get('io');
  if (io) {
    io.to(`auction_${auctionId}`).emit('highestBidUpdated', {
      auctionId: String(auctionId),
      amount: bid.amount,
      bidderId: String(bid.bidder_id),
      createdAt: bid.created_at,
    });
  }

  res.status(201).json({ bid });
});

// ----------------------------------------------------------------------------
// GET /api/auctions/:id/bids  -- bid history, paginated, newest first
// ----------------------------------------------------------------------------
const getBidHistory = asyncHandler(async (req, res) => {
  const auctionId = req.params.id;
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100);
  const skip = (page - 1) * limit;

  if (!mongoose.Types.ObjectId.isValid(auctionId)) {
    return res.json({ bids: [], page, limit });
  }

  const bids = await Bid.find({ auction_id: auctionId })
    .sort({ created_at: -1 })
    .skip(skip)
    .limit(limit)
    .populate('bidder_id', 'name'); // equivalent to the old JOIN users u ON u.id = b.bidder_id

  const shaped = bids.map((b) => ({
    id: b.id,
    amount: b.amount,
    created_at: b.created_at,
    bidder_id: b.bidder_id?._id ?? b.bidder_id,
    bidder_name: b.bidder_id?.name,
  }));

  res.json({ bids: shaped, page, limit });
});

module.exports = { placeBid, getBidHistory };
