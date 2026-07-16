// ============================================================================
// AUCTION MODEL
// ============================================================================
// Why this model exists: represents a single item up for auction, plus the
// denormalized "current highest bid" fields. These are denormalized on
// purpose -- reading current_highest_bid directly off the auction document
// is an O(1) lookup instead of scanning/aggregating the bids collection on
// every page load. The Bid collection remains the source of truth; these
// fields are kept in sync atomically whenever a new highest bid is placed
// (see bidController.js -- that's where the race-safety actually lives).
// ============================================================================

const mongoose = require('mongoose');
const applyToJSON = require('./_toJSON');
const { Schema } = mongoose;

const auctionSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 150 },
    description: { type: String, default: null },
    image_url: { type: String, default: null },
    starting_price: { type: Number, required: true, min: 0 },
    current_highest_bid: { type: Number, default: null }, // null until first bid
    current_highest_bidder_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    start_time: { type: Date, required: true },
    end_time: {
      type: Date,
      required: true,
      validate: {
        // Mirrors the old `end_after_start` CHECK constraint.
        validator: function (value) {
          return this.start_time == null || value > this.start_time;
        },
        message: 'end_time must be after start_time',
      },
    },
    status: { type: String, enum: ['upcoming', 'live', 'ended'], default: 'upcoming' },
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
  }
);

// Dashboard queries filter/sort by status and time constantly.
auctionSchema.index({ status: 1 });
auctionSchema.index({ end_time: 1 });

applyToJSON(auctionSchema);

module.exports = mongoose.model('Auction', auctionSchema);
