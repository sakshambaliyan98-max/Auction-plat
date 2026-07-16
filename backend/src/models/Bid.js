// ============================================================================
// BID MODEL
// ============================================================================
// Why this model exists: the immutable, append-only ledger of every bid ever
// placed. This is the audit trail / source of truth -- auction.current_highest_bid
// is just a cache of "the top row here." We NEVER update or delete a bid
// document, we only insert. That immutability is itself a race-condition
// defense: there's no "last writer wins" update conflict to worry about on
// this collection.
// ============================================================================

const mongoose = require('mongoose');
const applyToJSON = require('./_toJSON');
const { Schema } = mongoose;

const bidSchema = new Schema(
  {
    auction_id: { type: Schema.Types.ObjectId, ref: 'Auction', required: true },
    bidder_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true, min: [0.01, 'amount must be greater than 0'] },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

// Supports "get current highest bid for auction X" quickly.
bidSchema.index({ auction_id: 1, amount: -1 });

// Supports "get bid history for auction X, newest first" for the bid timeline UI.
bidSchema.index({ auction_id: 1, created_at: -1 });

applyToJSON(bidSchema);

module.exports = mongoose.model('Bid', bidSchema);
