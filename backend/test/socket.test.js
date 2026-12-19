const { test } = require('node:test');
const assert = require('node:assert/strict');
const Auction = require('../src/models/Auction');
const { tick, registerAuctionSocketHandlers } = require('../src/sockets/auctionSocket');

function fixture(t, due = []) {
  const events = [];
  const io = {
    sockets: { adapter: { rooms: new Map() } },
    to: name => ({ emit: (event, data) => events.push({ name, event, data }) }),
  };
  t.mock.method(Auction, 'find', () => ({ select: () => ({ lean: () => due }) }));
  return { io, events };
}

test('a missed window closes directly and uses the winner returned by the write', async t => {
  const now = new Date();
  const { io, events } = fixture(t, [{ _id: 'lot', end_time: now }]);
  t.mock.method(Auction, 'findOneAndUpdate', async (filter, update, options) => {
    assert.equal(filter.end_time.$lte, now);
    assert.equal(update.$set.status, 'ended');
    assert.equal(options.new, true);
    return { id: 'lot', current_highest_bidder_id: 'sam', current_highest_bid: 99 };
  });
  await tick(io, now);
  assert.deepEqual(events.map(e => e.event), ['auctionEnded', 'winnerDeclared']);
  assert.deepEqual(events[1].data, { auctionId: 'lot', winnerId: 'sam', winningBid: 99 });
});

test('a lost transition race emits no duplicate event', async t => {
  const { io, events } = fixture(t, [{ _id: 'lot', end_time: new Date(Date.now() + 60000) }]);
  t.mock.method(Auction, 'findOneAndUpdate', async (filter, update) => {
    assert.equal(filter.status, 'upcoming');
    assert.equal(update.$set.status, 'live');
    return null;
  });
  await tick(io);
  assert.deepEqual(events, []);
});

test('room membership ignores malformed input and normalizes IDs', async t => {
  const { io } = fixture(t);
  const rooms = new Set();
  const handlers = {};
  io.on = (_, connect) => connect({
    on: (event, fn) => { handlers[event] = fn; },
    join: name => rooms.add(name), leave: name => rooms.delete(name),
  });
  const stop = registerAuctionSocketHandlers(io);
  t.after(stop);
  for (const payload of [null, {}, { auctionId: 'oops' }]) handlers.joinAuction(payload);
  assert.equal(rooms.size, 0);
  handlers.joinAuction({ auctionId: 'A'.repeat(24) });
  assert.ok(rooms.has('auction_' + 'a'.repeat(24)));
  handlers.leaveAuction({ auctionId: 'a'.repeat(24) });
  assert.equal(rooms.size, 0);
});
