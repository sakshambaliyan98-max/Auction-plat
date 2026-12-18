import WatchButton from '../components/WatchButton';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../api/axios';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import CountdownTimer from '../components/CountdownTimer';
import BidHistory from '../components/BidHistory';

export default function AuctionDetail() {
  const { id } = useParams();
  const { socket } = useSocket();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [auction, setAuction] = useState(null);
  const [bids, setBids] = useState([]);
  const [remainingMs, setRemainingMs] = useState(null);
  const [bidAmount, setBidAmount] = useState('');
  const [placing, setPlacing] = useState(false);
  const [bidError, setBidError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [winner, setWinner] = useState(null);

  const loadAuction = useCallback(async () => {
    const [auctionRes, bidsRes] = await Promise.all([
      api.get(`/auctions/${id}`),
      api.get(`/auctions/${id}/bids`),
    ]);
    setAuction(auctionRes.data.auction);
    setBids(bidsRes.data.bids);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadAuction().catch(() => setLoading(false));
  }, [loadAuction]);

  // Join this auction's socket room so we only receive events relevant to
  // this specific lot, and leave it on unmount / when navigating away.
  useEffect(() => {
    if (!socket) return;

    // auctionId is a Mongo ObjectId hex string now (not a numeric SQL id),
    // so we compare it against the route param as a plain string.
    socket.emit('joinAuction', { auctionId: id });

    const onHighestBid = (payload) => {
      if (payload.auctionId !== id) return;
      setAuction((prev) => (prev ? { ...prev, current_highest_bid: payload.amount, current_highest_bidder_id: payload.bidderId } : prev));
      setBids((prev) => [
        { id: `live-${payload.createdAt}`, amount: payload.amount, created_at: payload.createdAt, bidder_id: payload.bidderId, bidder_name: payload.bidderId === user?.id ? 'You' : `Bidder #${payload.bidderId}` },
        ...prev,
      ]);
      if (payload.bidderId !== user?.id) {
        showToast(`New bid: ₹${Number(payload.amount).toLocaleString('en-IN')}`, 'info');
      }
    };

    const onTimerUpdate = (payload) => {
      if (payload.auctionId !== id) return;
      setRemainingMs(payload.remainingMs);
    };

    const onAuctionStarted = (payload) => {
      if (payload.auctionId !== id) return;
      setAuction((prev) => (prev ? { ...prev, status: 'live' } : prev));
      showToast('This auction is now live.', 'success');
    };

    const onAuctionEnded = (payload) => {
      if (payload.auctionId !== id) return;
      setAuction((prev) => (prev ? { ...prev, status: 'ended' } : prev));
    };

    const onWinnerDeclared = (payload) => {
      if (payload.auctionId !== id) return;
      setWinner(payload);
      showToast(
        payload.winnerId
          ? payload.winnerId === user?.id
            ? 'You won this lot.'
            : 'Auction closed — winner declared.'
          : 'Auction closed — no bids were placed.',
        payload.winnerId === user?.id ? 'success' : 'info'
      );
    };

    socket.on('highestBidUpdated', onHighestBid);
    socket.on('timerUpdate', onTimerUpdate);
    socket.on('auctionStarted', onAuctionStarted);
    socket.on('auctionEnded', onAuctionEnded);
    socket.on('winnerDeclared', onWinnerDeclared);

    return () => {
      socket.emit('leaveAuction', { auctionId: id });
      socket.off('highestBidUpdated', onHighestBid);
      socket.off('timerUpdate', onTimerUpdate);
      socket.off('auctionStarted', onAuctionStarted);
      socket.off('auctionEnded', onAuctionEnded);
      socket.off('winnerDeclared', onWinnerDeclared);
    };
  }, [socket, id, user?.id, showToast]);

  const handleBid = async (e) => {
    e.preventDefault();
    setBidError(null);
    setPlacing(true);
    try {
      await api.post(`/auctions/${id}/bid`, { amount: parseFloat(bidAmount) });
      setBidAmount('');
      // No need to optimistically update state here -- the highestBidUpdated
      // socket event (broadcast to everyone including this tab) does that,
      // which keeps a single source of truth for "what actually got saved."
    } catch (err) {
      setBidError(err.response?.data?.error || 'Could not place bid.');
    } finally {
      setPlacing(false);
    }
  };

  if (loading) {
    return <div className="max-w-4xl mx-auto px-6 py-16 text-ledger/50 text-center">Loading lot…</div>;
  }
  if (!auction) {
    return <div className="max-w-4xl mx-auto px-6 py-16 text-center text-gavel-bright">Auction not found.</div>;
  }

  const currentBid = auction.current_highest_bid ?? auction.starting_price;
  const minNextBid = Number(currentBid) + 1;

  return (
    <div className="max-w-4xl mx-auto px-6 py-10">
      <div className="grid md:grid-cols-2 gap-8">
        <div className="aspect-square bg-floor-raised rounded-sm overflow-hidden">
          {auction.image_url ? (
            <img src={auction.image_url} alt={auction.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center font-display text-4xl text-ledger/30">
              Lot {auction.id}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5">
          <div>
            <p className="font-ledger text-xs tracking-[0.2em] text-brass uppercase mb-2">Lot #{auction.id}</p>
            <h1 className="font-display text-3xl leading-tight">{auction.title}</h1>
            <WatchButton auction={auction} />
            {auction.description && <p className="text-ledger/60 text-sm mt-3">{auction.description}</p>}
          </div>

          <div className="card p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-ledger/50">
                  {auction.current_highest_bid ? 'Current highest bid' : 'Starting price'}
                </p>
                <p className="font-ledger text-3xl text-brass">
                  ₹{Number(currentBid).toLocaleString('en-IN')}
                </p>
              </div>
              <CountdownTimer remainingMs={remainingMs} status={auction.status} />
            </div>

            {winner && (
              <div className="border border-won/40 bg-won/10 rounded-sm px-4 py-3 text-sm text-won">
                {winner.winnerId
                  ? `Winning bid: ₹${Number(winner.winningBid).toLocaleString('en-IN')} — Bidder #${winner.winnerId}`
                  : 'This auction closed with no bids.'}
              </div>
            )}

            {auction.status === 'live' && user && (
              <form onSubmit={handleBid} className="flex flex-col gap-2">
                {bidError && <p className="text-gavel-bright text-xs">{bidError}</p>}
                <div className="flex gap-2">
                  <input
                    type="number"
                    step="0.01"
                    min={minNextBid}
                    required
                    value={bidAmount}
                    onChange={(e) => setBidAmount(e.target.value)}
                    placeholder={`Min ₹${minNextBid.toLocaleString('en-IN')}`}
                    className="input-field"
                  />
                  <button type="submit" disabled={placing} className="btn-primary whitespace-nowrap">
                    {placing ? 'Placing…' : 'Place bid'}
                  </button>
                </div>
              </form>
            )}
            {auction.status === 'live' && !user && (
              <p className="text-sm text-ledger/50">Sign in to place a bid.</p>
            )}
            {auction.status === 'upcoming' && (
              <p className="text-sm text-ledger/50">Bidding opens when this lot goes live.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-10">
        <h2 className="font-display text-xl mb-3">Bid history</h2>
        <div className="card px-5">
          <BidHistory bids={bids} />
        </div>
      </div>
    </div>
  );
}
