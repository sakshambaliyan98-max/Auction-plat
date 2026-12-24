# Real-time auction platform

Run timed auctions with live bids, bid history and a shared countdown. Admins create lots and set auction times. Bidders can browse lots, follow a live auction and see the winner when bidding closes.

**Frontend** · React, Vite, Tailwind CSS and Socket.IO  
**Backend** · Node.js, Express, Mongoose and MongoDB

## How bidding works

1. The [bid controller](backend/src/controllers/bidController.js) checks the auction and the proposed amount.
2. A conditional MongoDB update accepts a bid only if it beats the current price. For example, if a bid of 5100 commits first, a competing bid of 5000 can no longer replace it.
3. A transaction saves the auction update and bid history entry together. This requires a MongoDB replica set.
4. After the transaction commits, the server emits `highestBidUpdated` to the auction room. The [socket handler](backend/src/sockets/auctionSocket.js) manages live updates and countdowns.

## Run locally

Install Node.js and npm. Use your own MongoDB replica set or Atlas database. Start from a fresh clone and use two terminals.

### 1. Start the API

```bash
git clone https://github.com/sakshambaliyan98-max/Auction-plat.git
cd Auction-plat/backend
npm ci
```

Create `backend/.env` using the settings below. Replace all three placeholders with your database URI and two different, randomly generated secrets. Keep them out of version control.

```dotenv
PORT=5000
NODE_ENV=development
MONGODB_URI=<your-replica-set-connection-string>
JWT_SECRET=<access-token-secret>
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=<refresh-token-secret>
JWT_REFRESH_EXPIRES_IN=7d
CLIENT_URL=http://localhost:3000
```

Run `npm run dev` in `backend/`. Open [the health endpoint](http://localhost:5000/health) and check for `{"status":"ok"}`.

### 2. Start the frontend

In the second terminal, start at the repository root.

```bash
cd frontend
npm ci
```

Create `frontend/.env` with only these public URLs.

```dotenv
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

Run `npm run dev` and open [the dashboard](http://localhost:3000).

### 3. Try a live auction

Register a local test account. In mongosh, select the development database from your connection string and promote that account using its email address.

```js
db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
```

Sign out and back in to refresh the role. Create an auction in the admin panel. Open a second browser session with a bidder account and place a bid once the auction starts. Check that both sessions show the same price without refreshing.

## Testing and limitations

The original manual checks covered authentication, role checks, invalid inputs, 20 concurrent bid requests, live auction events and the frontend build. To repeat the build, run `npm run build` in `frontend/`.

Automated regression tests, image uploads, watchlists and reminder emails remain open work. Lot images currently use URLs.
