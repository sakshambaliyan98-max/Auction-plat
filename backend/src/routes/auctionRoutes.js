// ============================================================================
// AUCTION ROUTES
// ============================================================================

const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, requireRole } = require('../middleware/authMiddleware');
const {
  listAuctions,
  listWatchlist,
  updateWatchlist,
  getAuction,
  createAuction,
  updateAuction,
  deleteAuction,
} = require('../controllers/auctionController');
const bidRoutes = require('./bidRoutes');

const router = express.Router();

const auctionRules = [
  body('title').trim().isLength({ min: 3, max: 150 }).withMessage('Title must be 3-150 characters'),
  body('starting_price').isFloat({ gt: 0 }).withMessage('Starting price must be a positive number'),
  body('start_time').isISO8601().withMessage('start_time must be a valid ISO8601 date'),
  body('end_time')
    .isISO8601()
    .withMessage('end_time must be a valid ISO8601 date')
    .custom((value, { req }) => new Date(value) > new Date(req.body.start_time))
    .withMessage('end_time must be after start_time'),
];

// Register before /:id so "watchlist" isn't parsed as an auction ID.
router.get('/watchlist', protect, listWatchlist);
router.put('/:id/watchlist', protect, updateWatchlist);
router.delete('/:id/watchlist', protect, updateWatchlist);

// Public reads
router.get('/', listAuctions);
router.get('/:id', getAuction);

// Admin-only writes
router.post('/', protect, requireRole('admin'), validate(auctionRules), createAuction);
router.put('/:id', protect, requireRole('admin'), validate(auctionRules), updateAuction);
router.delete('/:id', protect, requireRole('admin'), deleteAuction);

// Nested bid routes: /api/auctions/:id/bid and /api/auctions/:id/bids
// mergeParams lets bidRoutes read req.params.id from this parent router
router.use('/:id', bidRoutes);

module.exports = router;
