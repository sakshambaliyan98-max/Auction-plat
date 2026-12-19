const Auction = require('../models/Auction');

const room = id => 'auction_' + id;

// Sweep even with zero viewers. A conditional write elects one publisher
// per transition and returns the committed winner, including last-second bids.
async function tick(io, now = new Date()) {
  const due = Auction.find({
    $or: [
      { status: 'upcoming', start_time: { $lte: now } },
      { status: 'live', end_time: { $lte: now } },
    ],
  }).select('end_time').lean();

  for await (const lot of due) {
    const closing = lot.end_time <= now;
    const guard = closing
      ? { status: { $in: ['upcoming', 'live'] }, end_time: { $lte: now } }
      : { status: 'upcoming', start_time: { $lte: now }, end_time: { $gt: now } };
    const updated = await Auction.findOneAndUpdate(
      { _id: lot._id, ...guard },
      { $set: { status: closing ? 'ended' : 'live' } },
      { new: true }
    );
    if (!updated) continue;
    const auctionId = updated.id;
    const channel = io.to(room(auctionId));
    channel.emit(closing ? 'auctionEnded' : 'auctionStarted', { auctionId });
    if (closing) {
      channel.emit('winnerDeclared', {
        auctionId,
        winnerId: updated.current_highest_bidder_id?.toString() ?? null,
        winningBid: updated.current_highest_bid,
      });
    }
  }

  // One batched countdown query for rooms with connected spectators.
  const ids = [];
  for (const name of io.sockets.adapter.rooms.keys()) {
    if (/^auction_[a-f0-9]{24}$/.test(name)) ids.push(name.slice(8));
  }
  if (!ids.length) return;
  const watched = await Auction.find({ _id: { $in: ids }, status: { $ne: 'ended' } })
    .select('end_time');
  for (const lot of watched) {
    io.to(room(lot.id)).emit('timerUpdate', {
      auctionId: lot.id, remainingMs: Math.max(0, lot.end_time.getTime() - Date.now()),
    });
  }
}

function registerAuctionSocketHandlers(io) {
  io.on('connection', socket => {
    for (const [event, method] of [['joinAuction', 'join'], ['leaveAuction', 'leave']]) {
      socket.on(event, data => {
        const id = data?.auctionId;
        if (typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id)) {
          socket[method](room(id.toLowerCase()));
        }
      });
    }
  });

  let stopped = false;
  let timer;
  async function run() {
    try {
      await tick(io);
    } catch (error) {
      console.error('Auction clock failed, retrying next tick', error);
    }
    if (!stopped) timer = setTimeout(run, 1000);
  }
  run();
  return () => { stopped = true; clearTimeout(timer); };
}

module.exports = { registerAuctionSocketHandlers, tick };
