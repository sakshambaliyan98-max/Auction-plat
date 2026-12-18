import WatchButton from '../components/WatchButton';
import { useAuth } from '../context/AuthContext';
import { useEffect, useState } from 'react';
import api from '../api/axios';
import AuctionCard from '../components/AuctionCard';

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ended', label: 'Closed' },
];

export default function Dashboard() {
  const { user } = useAuth();
  const [watching, setWatching] = useState(false);
  const [revision, setRevision] = useState(0);
  const [sort, setSort] = useState('ending');
  const [maxPrice, setMaxPrice] = useState('');
  const [auctions, setAuctions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    // Debounce search input so we don't fire a request on every keystroke
    const timeout = setTimeout(() => {
      api
        .get(watching ? '/auctions/watchlist' : '/auctions', {
          params: { page: pagination.page, limit: 12, sort, maxPrice: maxPrice || undefined, status: status || undefined, search: search || undefined },
          signal: controller.signal,
        })
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          if (data.pagination.page > Math.max(1, data.pagination.totalPages)) {
            setPagination({ ...data.pagination, page: Math.max(1, data.pagination.totalPages) });
            return;
          }
          setAuctions(data.auctions);
          setPagination(data.pagination);
        })
        .catch((err) => {
          if (!controller.signal.aborted) setError(err.response?.data?.error || 'Could not load auctions.');
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 300);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [status, search, pagination.page, watching, revision, sort, maxPrice]);

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="font-ledger text-xs tracking-[0.2em] text-brass uppercase mb-1">Today's Lots</p>
          <h1 className="font-display text-3xl">{watching ? 'My watchlist' : 'All auctions'}</h1>
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            aria-label="Search lots"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            placeholder="Search lots…"
            className="input-field sm:!w-44"
          />
          <input type="number" min="0" step="any" aria-label="Maximum price in rupees"
            placeholder="Max price (₹)" className="input-field sm:!w-36" value={maxPrice}
            onChange={e => {
              setMaxPrice(e.target.value);
              setPagination(p => ({ ...p, page: 1 }));
            }} />
          <select aria-label="Sort lots" value={sort} className="input-field sm:!w-48"
            onChange={e => {
              setSort(e.target.value);
              setPagination(p => ({ ...p, page: 1 }));
            }}>
            <option value="ending">Ending first</option>
            <option value="newest">Newest first</option>
            <option value="price_asc">Price low to high</option>
            <option value="price_desc">Price high to low</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {user && (
          <button aria-pressed={watching} className={watching ? 'btn-primary' : 'btn-secondary'}
            onClick={() => {
              setWatching(!watching);
              setPagination(p => ({ ...p, page: 1 }));
            }}>
            ★ Watchlist
          </button>
        )}
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            onClick={() => {
              setStatus(f.value);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            className={`text-xs uppercase tracking-wide px-3 py-1.5 rounded-sm border transition-colors ${
              status === f.value
                ? 'bg-brass text-floor border-brass'
                : 'border-floor-border text-ledger/60 hover:border-brass hover:text-brass'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <p className="text-gavel-bright text-sm mb-4">{error}</p>}

      {error ? null : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card aspect-[4/3] animate-pulse bg-floor-raised" />
          ))}
        </div>
      ) : auctions.length === 0 ? (
        <div className="card p-12 text-center text-ledger/50">
           {watching && !search && !status && !maxPrice
            ? 'Your watchlist is empty. Turn off Watchlist and select ☆ Watch on a lot.'
            : 'No lots match this search. Try a different filter.'}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {auctions.map((a) => (
              <div key={a.id} className="relative flex flex-col">
                <AuctionCard auction={a} />
                <div className="absolute right-3 top-3">
                  <WatchButton auction={a} onRemove={watching ? () => setRevision(n => n + 1) : undefined} />
                </div>
              </div>
            ))}
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-10">
              <button
                disabled={pagination.page <= 1}
                onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
                className="btn-secondary !px-3 !py-1.5 text-xs"
              >
                Previous
              </button>
              <span className="text-xs text-ledger/50 font-ledger">
                {pagination.page} / {pagination.totalPages}
              </span>
              <button
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                className="btn-secondary !px-3 !py-1.5 text-xs"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
