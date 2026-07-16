export default function BidHistory({ bids }) {
  if (bids.length === 0) {
    return <p className="text-ledger/50 text-sm py-6 text-center">No bids yet. Be the first.</p>;
  }

  return (
    <ul className="divide-y divide-floor-border">
      {bids.map((bid, i) => (
        <li key={bid.id} className="flex items-center justify-between py-3 text-sm">
          <div className="flex items-center gap-3">
            <span className="font-ledger text-ledger/40 w-6 text-right">
              {String(bids.length - i).padStart(2, '0')}
            </span>
            <span className="text-ledger">{bid.bidder_name}</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-ledger text-brass">₹{Number(bid.amount).toLocaleString('en-IN')}</span>
            <span className="text-ledger/40 text-xs w-16 text-right">
              {new Date(bid.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
