import { Link } from 'react-router-dom';

const STATUS_LABEL = {
  upcoming: 'Upcoming',
  live: 'Live',
  ended: 'Closed',
};

export default function AuctionCard({ auction }) {
  const currentBid = auction.current_highest_bid ?? auction.starting_price;

  return (
    <Link
      to={`/auctions/${auction.id}`}
      className="card flex-1 group overflow-hidden hover:border-brass transition-colors duration-150 flex flex-col"
    >
      <div className="aspect-[4/3] bg-floor-raised overflow-hidden">
        {auction.image_url ? (
          <img
            src={auction.image_url}
            alt={auction.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-ledger/30 font-display text-3xl">
            Lot {auction.id}
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-center justify-between">
          <span
            className={`text-[10px] uppercase tracking-widest font-semibold px-2 py-0.5 rounded-sm ${
              auction.status === 'live'
                ? 'bg-won/20 text-won'
                : auction.status === 'upcoming'
                ? 'bg-brass/20 text-brass'
                : 'bg-floor-raised text-ledger/50'
            }`}
          >
            {STATUS_LABEL[auction.status]}
          </span>
        </div>

        <h3 className="font-display text-lg leading-snug line-clamp-2">{auction.title}</h3>

        <div className="mt-auto pt-2 border-t border-floor-border flex items-end justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wide text-ledger/50">
              {auction.current_highest_bid ? 'Current bid' : 'Starting price'}
            </p>
            <p className="font-ledger text-brass text-lg">₹{Number(currentBid).toLocaleString('en-IN')}</p>
          </div>
        </div>
      </div>
    </Link>
  );
}
