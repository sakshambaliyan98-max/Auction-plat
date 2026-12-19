import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const Watchlist = createContext(null);

export function WatchlistProvider({ children }) {
  const { user } = useAuth();
  const [ids, setIds] = useState(null);
  const { showToast } = useToast();

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    api.get('/auctions/watchlist', { params: { idsOnly: true }, signal: controller.signal })
      .then(({ data }) => setIds(data.ids))
      .catch(() => {
        if (!controller.signal.aborted) showToast('Could not load your watchlist. Reload to retry.', 'error');
      });
    return () => controller.abort();
  }, [user, showToast]);

  return <Watchlist.Provider value={{ ids, setIds }}>{children}</Watchlist.Provider>;
}

export default function WatchButton({ auction, onRemove }) {
  const { ids, setIds } = useContext(Watchlist);
  const { showToast } = useToast();
  const [pending, setPending] = useState(false);
  if (!ids) return null;
  const { id, title } = auction;
  const saved = ids.includes(id);

  async function toggle() {
    setPending(true);
    try {
      await api.request({ method: saved ? 'delete' : 'put', url: `/auctions/${id}/watchlist` });
      setIds(previous => saved ? previous.filter(item => item !== id) : [...previous, id]);
      if (saved) onRemove?.();
      showToast(saved ? 'Removed from watchlist' : 'Saved to watchlist', 'success');
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not update watchlist.', 'error');
    } finally {
      setPending(false);
    }
  }

  return (
    <button type="button" disabled={pending} onClick={toggle} aria-pressed={saved}
      aria-label={`Watch ${title}`}
      className="btn-secondary !bg-floor !text-brass !px-3 !py-1.5 text-xs">
      {saved ? '★ Watching' : '☆ Watch'}
    </button>
  );
}
