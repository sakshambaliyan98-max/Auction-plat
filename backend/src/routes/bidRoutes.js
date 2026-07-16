// ============================================================================
// BID ROUTES
// Mounted at /api/auctions/:id via auctionRoutes.js — mergeParams: true is
// required so req.params.id (the auction id from the parent path) is visible
// inside this router's handlers.
// ============================================================================

const express = require('express');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/authMiddleware');
const { placeBid, getBidHistory } = require('../controllers/bidController');

const router = express.Router({ mergeParams: true });

const bidRules = [
  body('amount').isFloat({ gt: 0 }).withMessage('Bid amount must be a positive number'),
];

router.post('/bid', protect, validate(bidRules), placeBid);
router.get('/bids', getBidHistory);

module.exports = router;
