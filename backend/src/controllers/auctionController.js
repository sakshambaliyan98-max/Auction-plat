// ============================================================================
// AUCTION CONTROLLER
// ============================================================================

const mongoose = require('mongoose');
const Auction = require('../models/Auction');
const User = require('../models/User');
const Bid = require('../models/Bid');
const asyncHandler = require('../utils/asyncHandler');

// ----------------------------------------------------------------------------
// GET /api/auctions  -- list, with pagination + optional status/search filter
// ----------------------------------------------------------------------------
const sorts = new Map([
  ['ending', { end_time: 1, _id: 1 }],
  ['newest', { created_at: -1, _id: -1 }],
  ['price_asc', { price: 1, _id: 1 }],
  ['price_desc', { price: -1, _id: 1 }],
]);

async function list(req, res, filter) {
  const { sort = 'ending', maxPrice } = req.query;
  const order = sorts.get(sort);
  if (!order) return res.status(400).json({ error: 'Invalid sort order' });

  const price = { $ifNull: ['$current_highest_bid', '$starting_price'] };
  if (maxPrice !== undefined) {
    if (typeof maxPrice !== 'string' || !/^\d+(\.\d+)?$/.test(maxPrice) || !Number.isFinite(Number(maxPrice))) {
      return res.status(400).json({ error: 'Enter a valid maximum price' });
    }
    filter.$expr = { $lte: [price, Number(maxPrice)] };
  }

  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.max(1, Math.min(parseInt(req.query.limit) || 20, 100)); // cap to prevent abuse
  const skip = (page - 1) * limit;

  const { status, search } = req.query;
  if ((status && typeof status !== 'string') || (search && typeof search !== 'string')) {
    return res.status(400).json({ error: 'Invalid search or status' });
  }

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

  // Only compute a sort key when ordering by the displayed price.
  const results = order.price
    ? Auction.aggregate([
        { $match: filter },
        { $addFields: { price } },
        { $sort: order },
        { $skip: skip },
        { $limit: limit },
        { $unset: 'price' },
      ]).then(rows => rows.map(row => Auction.hydrate(row)))
    : Auction.find(filter).sort(order).skip(skip).limit(limit);

  const [total, auctions] = await Promise.all([
    Auction.countDocuments(filter),
    results,
  ]);

  res.json({
    auctions,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

const listAuctions = asyncHandler((req, res) => list(req, res, {}));

const listWatchlist = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('watchlist');
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (req.query.idsOnly === 'true') return res.json({ ids: user.watchlist });
  return list(req, res, { _id: { $in: user.watchlist } });
});

const updateWatchlist = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const adding = req.method === 'PUT';
  if (!mongoose.isObjectIdOrHexString(id) || (adding && !(await Auction.exists({ _id: id })))) {
    return res.status(404).json({ error: 'Auction not found' });
  }

  const filter = { _id: req.user.id };
  // Check capacity atomically while allowing retries of an existing save.
  if (adding) filter.$or = [{ watchlist: id }, { 'watchlist.199': { $exists: false } }];
  const change = adding ? { $addToSet: { watchlist: id } } : { $pull: { watchlist: id } };
  const result = await User.updateOne(filter, change);
  if (!result.matchedCount) {
    return res.status(409).json({ error: 'Cannot save this lot. Watchlists hold up to 200 lots.' });
  }
  res.status(204).send();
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

  // A scheduler tick may start this lot while the edit is in flight.
  const auction = await Auction.findOneAndUpdate(
    { _id: req.params.id, status: 'upcoming', start_time: { $gt: new Date() } },
    { title, description, image_url, starting_price, start_time, end_time },
    { new: true, runValidators: true }
  );
  if (!auction) {
    if (!await Auction.exists({ _id: req.params.id })) {
      return res.status(404).json({ error: 'Auction not found' });
    }
    return res.status(400).json({ error: 'Cannot edit an auction that has already started' });
  }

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
  await Promise.all([
    Bid.deleteMany({ auction_id: deleted.id }),
    User.updateMany({ watchlist: deleted.id }, { $pull: { watchlist: deleted.id } }),
  ]);

  res.status(204).send();
});

module.exports = { listAuctions, listWatchlist, updateWatchlist, getAuction, createAuction, updateAuction, deleteAuction };
