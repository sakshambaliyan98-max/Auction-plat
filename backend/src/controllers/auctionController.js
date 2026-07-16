// ============================================================================
// AUCTION CONTROLLER
// ============================================================================

const mongoose = require('mongoose');
const Auction = require('../models/Auction');
const Bid = require('../models/Bid');
const asyncHandler = require('../utils/asyncHandler');

// ----------------------------------------------------------------------------
// GET /api/auctions  -- list, with pagination + optional status/search filter
// ----------------------------------------------------------------------------
const listAuctions = asyncHandler(async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 20, 100); // cap to prevent abuse
  const skip = (page - 1) * limit;

  const { status, search } = req.query;
  const filter = {};

  if (status) {
    filter.status = status;
  }
  if (search) {
    // Case-insensitive substring match -- equivalent to the old `title ILIKE '%search%'`.
    // Escape regex metacharacters in the user's input so it's treated as a
    // literal substring, not an attacker-controlled regex.
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.title = new RegExp(escaped, 'i');
  }

  const [total, auctions] = await Promise.all([
    Auction.countDocuments(filter),
    Auction.find(filter).sort({ end_time: 1 }).skip(skip).limit(limit),
  ]);

  res.json({
    auctions,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
});

// ----------------------------------------------------------------------------
// GET /api/auctions/:id
// ----------------------------------------------------------------------------
const getAuction = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Auction not found' });
  }

  const auction = await Auction.findById(req.params.id);
  if (!auction) {
    return res.status(404).json({ error: 'Auction not found' });
  }
  res.json({ auction });
});

// ----------------------------------------------------------------------------
// POST /api/auctions  (protected, admin only)
// ----------------------------------------------------------------------------
const createAuction = asyncHandler(async (req, res) => {
  const { title, description, image_url, starting_price, start_time, end_time } = req.body;

  const auction = await Auction.create({
    title,
    description,
    image_url,
    starting_price,
    start_time,
    end_time,
    created_by: req.user.id,
  });

  res.status(201).json({ auction });
});

// ----------------------------------------------------------------------------
// PUT /api/auctions/:id  (protected, admin only)
// Only allows editing auctions that haven't started yet -- once bidding has
// begun, changing the starting price or timing would be unfair/inconsistent.
// ----------------------------------------------------------------------------
const updateAuction = asyncHandler(async (req, res) => {
  const { title, description, image_url, starting_price, start_time, end_time } = req.body;

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Auction not found' });
  }

  const existing = await Auction.findById(req.params.id).select('status');
  if (!existing) {
    return res.status(404).json({ error: 'Auction not found' });
  }
  if (existing.status !== 'upcoming') {
    return res.status(400).json({ error: 'Cannot edit an auction that has already started' });
  }

  const auction = await Auction.findByIdAndUpdate(
    req.params.id,
    { title, description, image_url, starting_price, start_time, end_time },
    { new: true, runValidators: true }
  );

  res.json({ auction });
});

// ----------------------------------------------------------------------------
// DELETE /api/auctions/:id  (protected, admin only)
// ----------------------------------------------------------------------------
const deleteAuction = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Auction not found' });
  }

  const deleted = await Auction.findByIdAndDelete(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Auction not found' });
  }

  // Mirrors the old `ON DELETE CASCADE` on bids.auction_id -- Mongo has no
  // built-in referential actions, so the cascade has to be done explicitly.
  await Bid.deleteMany({ auction_id: deleted.id });

  res.status(204).send();
});

module.exports = { listAuctions, getAuction, createAuction, updateAuction, deleteAuction };
