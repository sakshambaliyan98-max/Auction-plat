const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const app = require('../src/app');
const Auction = require('../src/models/Auction');
const User = require('../src/models/User');
const { generateAccessToken } = require('../src/utils/jwt');

const Bid = require('../src/models/Bid');
const { tick } = require('../src/sockets/auctionSocket');

const dbName = 'auction_clock_' + randomUUID().replaceAll('-', '');
let server, user;
before(async () => {
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect(process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017', {
    dbName, serverSelectionTimeoutMS: 5000,
  });
  user = await User.create({ name: 'Sam', email: 'sam@example.org', password_hash: 'unused' });
  server = app.listen(0, '127.0.0.1');
});
after(async () => {
  server?.close();
  if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

function clock() {
  const events = [];
  return {
    events, sockets: { adapter: { rooms: new Map() } },
    to: room => ({ emit: (name, data) => events.push({ room, name, ...data }) }),
  };
}

function bid(id, amount) {
  return fetch('http://127.0.0.1:' + server.address().port + '/api/auctions/' + id + '/bid', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + generateAccessToken(user), 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount }),
  });
}

test('restart catches up unattended lots once, even with overlapping sweeps', async () => {
  const io = clock();
  const lot = await Auction.create({
    title: 'Missed window', starting_price: 10,
    start_time: new Date(Date.now() - 5000), end_time: new Date(Date.now() - 1000),
  });
  await Promise.all([tick(io), tick(io)]);
  assert.equal((await Auction.findById(lot.id)).status, 'ended');
  assert.deepEqual(io.events.map(e => e.name), ['auctionEnded', 'winnerDeclared']);
  assert.equal(io.events[1].winnerId, null);
  assert.equal((await bid(lot.id, 30)).status, 400);
});

test('unwatched start, room countdown and deadline with a winning bid', async () => {
  const io = clock();
  const lot = await Auction.create({
    title: 'Camera', starting_price: 20, start_time: new Date(Date.now() - 5000),
    end_time: new Date(Date.now() + 60000), current_highest_bid: 33, current_highest_bidder_id: user.id,
  });
  await tick(io);
  assert.deepEqual(io.events.map(e => e.name), ['auctionStarted']);
  io.sockets.adapter.rooms.set('auction_' + lot.id, new Set(['viewer']));
  await tick(io);
  assert.ok(io.events[1].remainingMs > 0);
  await tick(io, lot.end_time);
  assert.equal(io.events.at(-1).winningBid, 33);
  assert.equal(io.events.at(-1).winnerId, user.id);
});

test('20 simultaneous equal bids commit exactly one audit row and winner', async t => {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') return t.skip('Requires a replica set');
  await Bid.init();
  const lot = await Auction.create({
    title: 'Lens', starting_price: 20, status: 'live',
    start_time: new Date(Date.now() - 5000), end_time: new Date(Date.now() + 60000),
  });
  const responses = await Promise.all(Array.from({ length: 20 }, () => bid(lot.id, 50)));
  assert.equal(responses.filter(r => r.status === 201).length, 1);
  assert.ok(responses.every(r => [201, 400, 409].includes(r.status)));
  assert.equal(await Bid.countDocuments({ auction_id: lot.id }), 1);
  const saved = await Auction.findById(lot.id);
  assert.equal(saved.current_highest_bid, 50);
  assert.equal(String(saved.current_highest_bidder_id), user.id);
  await Auction.updateOne({ _id: lot.id }, { end_time: new Date(Date.now() - 1) });
  assert.equal((await bid(lot.id, 100)).status, 400);
  const io = clock();
  await tick(io);
  assert.equal(io.events.at(-1).winningBid, 50);
});
