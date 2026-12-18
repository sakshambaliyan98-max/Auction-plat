# Real-Time Live Auction Platform

A full-stack auction platform with real-time bidding, built to demonstrate
backend engineering, concurrency handling, and system design.

**Stack:** Node.js, Express, Socket.io, MongoDB (Mongoose), JWT, React, Tailwind

## Status: Feature-complete

- [x] Auth — register/login/refresh/logout, bcryptjs, JWT + refresh tokens, roles
- [x] Auction CRUD — pagination, search, status filter, admin-only writes
- [x] Race-condition-safe bidding — atomic conditional `findOneAndUpdate` +
      a multi-document transaction, verified with a 20-concurrent-request
      stress test (see below)
- [x] Real-time layer — join/leave rooms, live bid broadcast, server-authoritative
      countdown, auto start/end, winner declaration
- [x] Security — helmet, CORS, rate limiting, input validation, centralized errors
- [x] React frontend — login/register, dashboard with search/filter/pagination,
      live auction detail page (countdown, live bidding, bid history, toasts),
      profile page, admin panel (create/edit/delete lots)
- [x] Private watchlists, budget filtering and date or price sorting
- [x] MongoDB integration tests for watchlists and discovery
- [ ] Image upload and email notifications

## Watchlists and browsing

Sign in and choose **Watch** on a card or lot page. The **Watchlist** button
on the dashboard limits results to saved lots. Each account can save up to
200 lots. Select **Watching** to remove a lot.

Both `GET /api/auctions` and authenticated `GET /api/auctions/watchlist`
accept `sort` (ending, newest, price_asc, price_desc) and an inclusive
`maxPrice` in rupees alongside search, status, page and limit. Prices use
the highest bid or, before bidding starts, the starting price. The dashboard
shows prices as of the last fetch. Open a lot for live updates.

Use authenticated `PUT` or `DELETE` on `/api/auctions/:id/watchlist`
to save or remove a lot. Both return 204 on success. Add `?idsOnly=true`
to the watchlist GET endpoint for all saved IDs.

### Integration tests

Run `npm ci` and `npm test` inside `backend` with Node.js 20+ and a local
MongoDB server on port 27017. Set `TEST_MONGO_URI` to use another test
server. The suite creates and drops its own randomly named database.

## Folder Structure

```
auction-platform/
├── backend/
│   ├── src/
│   │   ├── config/db.js           # mongoose connection
│   │   ├── models/                # Mongoose schemas: User, Auction, Bid, RefreshToken
│   │   ├── controllers/           # auth, auction, bid logic
│   │   ├── routes/                # Express routers
│   │   ├── middleware/            # auth, validation
│   │   ├── sockets/auctionSocket.js
│   │   ├── utils/                 # jwt, asyncHandler
│   │   └── app.js
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/axios.js           # auth-aware client, auto token refresh
│   │   ├── context/               # Auth, Socket, Toast providers
│   │   ├── components/            # Navbar, AuctionCard, CountdownTimer, BidHistory
│   │   ├── pages/                 # Login, Register, Dashboard, AuctionDetail, Profile, AdminPanel
│   │   └── App.jsx / main.jsx
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   └── .env.example
└── README.md
```

## Setup

### Backend
```bash
cd backend
npm install
cp .env.example .env       # fill in MONGODB_URI and JWT secrets
npm run dev
```
There's no schema file to load — Mongoose creates collections and indexes
automatically the first time each model is used.

Bid placement uses a multi-document transaction, which MongoDB only supports
when running as a replica set. MongoDB Atlas is already one; for local dev,
see the setup notes in `backend/.env.example`.

`GET http://localhost:5000/health` should return `{"status":"ok"}`.

### Frontend
```bash
cd frontend
npm install
cp .env.example .env       # defaults already point at localhost:5000
npm run dev
```
Visit `http://localhost:3000`.

To make yourself an admin (needed to create auctions), run against your DB:
```js
// mongosh
use auction_platform
db.users.updateOne({ email: 'you@example.com' }, { $set: { role: 'admin' } })
```
Then log out and back in so your JWT picks up the new role.

## What's actually been verified (not just written)

This wasn't just written and assumed to work — it was run against a real
MongoDB replica-set instance and exercised directly:

- Register → login → protected routes: confirmed working
- 401 with no token, 403 for non-admin on admin routes: confirmed
- Input validation (bad email, short password, negative bids): confirmed rejected
- **20 truly concurrent bid requests fired at one auction**: exactly the
  correct bids won by strict ordering, final DB state fully consistent —
  no duplicate winners, no lost updates, auction doc and bid ledger always
  agreed thanks to the transaction wrapping both writes
- Full Socket.io lifecycle observed via a live test client:
  `auctionStarted` → `highestBidUpdated` → `auctionEnded` → `winnerDeclared`,
  countdown ticking accurately every second
- Frontend build verified with `vite build` (130 modules, zero errors) and
  served with `vite preview` against the live backend

One real bug was caught and fixed during this process: refresh tokens issued
within the same second collided on the unique index on `token` (identical
JWT signature). Fixed by adding a random `jti` claim to every refresh token.

## Design decisions worth explaining in an interview

- **Atomic conditional `findOneAndUpdate` over a lock** for the race-safe
  part of bidding: MongoDB has no row locks, but a single-document write is
  already atomic, so folding "is this bid still the highest?" directly into
  the update's filter closes the race with no lock and no waiting. A
  transaction then wraps that update together with the bid insert purely so
  the two writes succeed or fail as one unit — the transaction isn't what
  makes it race-safe, the atomic filter is.
- **`bids` collection is append-only** (insert-only, never updated/deleted) —
  the audit trail is immutable by construction, which is itself a
  concurrency safeguard: there's no update-conflict to worry about there.
- **Server-authoritative countdown**: the timer is computed from `end_time`
  in the database on every server-side tick and broadcast to clients, rather
  than each client running its own local countdown — this is what keeps a
  client that just reconnected in sync with everyone else.
- **bcryptjs instead of bcrypt**: avoids a native-compilation step that can
  fail in restrictive build environments (this sandbox included) and on some
  PaaS deploy targets; same hashing algorithm, pure JS.

## Future improvements

- Image upload (multer + S3/Cloudinary) instead of a plain image URL field
- Email reminders for watched lots
- Expand automated coverage (additional API tests, a scripted concurrent-bid
  test as a permanent regression check)
- Docker Compose for one-command local spin-up (app + a single-node Mongo
  replica set)
- Deployment to Render/Railway + MongoDB Atlas
- Mermaid architecture/ER/sequence diagrams in this README
