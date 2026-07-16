// ============================================================================
// DATABASE CONNECTION (MongoDB via Mongoose)
// ============================================================================
// Why a single shared mongoose connection instead of one client per request:
//   Mongoose maintains an internal connection pool over one logical
//   connection object, similar in spirit to the pg Pool this replaced --
//   models just use that shared connection, no manual checkout/release.
//
// Why bid placement still needs an explicit session (see bidController.js):
//   Ordinary queries (find, findOne, simple updates) don't need a session --
//   each one is already atomic at the single-document level. But placing a
//   bid needs to (a) atomically update the auction's cached "current highest
//   bid" AND (b) insert an immutable bid record, with both succeeding or
//   both failing together. That's a multi-document transaction, which is
//   why bidController explicitly starts a mongoose session for that one
//   operation -- everything else in this app is fine without one.
//
// IMPORTANT: multi-document transactions require MongoDB to be running as a
// replica set (MongoDB Atlas always is; for local dev see .env.example).
// ============================================================================

const mongoose = require('mongoose');
require('dotenv').config();

async function connectDB() {
  mongoose.set('strictQuery', true);

  await mongoose.connect(process.env.MONGODB_URI);

  console.log(`MongoDB connected -> ${mongoose.connection.name}`);

  mongoose.connection.on('error', (err) => {
    // Mirrors the old pool.on('error', ...) handler -- log, don't crash.
    console.error('Unexpected MongoDB connection error', err);
  });
}

module.exports = { connectDB, mongoose };
