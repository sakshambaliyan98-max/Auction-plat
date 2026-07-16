import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

const emptyForm = {
  title: '',
  description: '',
  image_url: '',
  starting_price: '',
  start_time: '',
  end_time: '',
};

// Converts a <input type="datetime-local"> value (no timezone, local time)
// into a proper ISO8601 UTC string the backend's isISO8601 validator expects.
function toISOString(localDateTime) {
  return localDateTime ? new Date(localDateTime).toISOString() : '';
}

export default function AdminPanel() {
  const [auctions, setAuctions] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState([]);
  const [loading, setLoading] = useState(false);
  const { showToast } = useToast();

  const loadAuctions = () => {
    api.get('/auctions', { params: { limit: 50 } }).then(({ data }) => setAuctions(data.auctions));
  };

  useEffect(() => {
    loadAuctions();
  }, []);

  const startEdit = (auction) => {
    setEditingId(auction.id);
    setForm({
      title: auction.title,
      description: auction.description || '',
      image_url: auction.image_url || '',
      starting_price: auction.starting_price,
      start_time: auction.start_time.slice(0, 16),
      end_time: auction.end_time.slice(0, 16),
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setErrors([]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);
    setLoading(true);

    const payload = {
      ...form,
      starting_price: parseFloat(form.starting_price),
      start_time: toISOString(form.start_time),
      end_time: toISOString(form.end_time),
    };

    try {
      if (editingId) {
        await api.put(`/auctions/${editingId}`, payload);
        showToast('Lot updated.', 'success');
      } else {
        await api.post('/auctions', payload);
        showToast('Lot created.', 'success');
      }
      resetForm();
      loadAuctions();
    } catch (err) {
      setErrors(err.response?.data?.errors || [err.response?.data?.error || 'Save failed.']);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this lot? This cannot be undone.')) return;
    try {
      await api.delete(`/auctions/${id}`);
      showToast('Lot deleted.', 'success');
      loadAuctions();
    } catch (err) {
      showToast(err.response?.data?.error || 'Delete failed.', 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 grid md:grid-cols-[1fr,1.3fr] gap-8">
      <div>
        <p className="font-ledger text-xs tracking-[0.2em] text-brass uppercase mb-2">
          {editingId ? 'Editing lot' : 'New lot'}
        </p>
        <h1 className="font-display text-2xl mb-6">{editingId ? `Edit lot #${editingId}` : 'Create a lot'}</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {errors.length > 0 && (
            <div className="text-sm text-gavel-bright bg-gavel/10 border border-gavel/30 rounded-sm px-3 py-2">
              {errors.map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </div>
          )}

          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Title</span>
            <input
              required
              className="input-field"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Description</span>
            <textarea
              rows={3}
              className="input-field"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Image URL</span>
            <input
              className="input-field"
              value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              placeholder="https://…"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Starting price (₹)</span>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              className="input-field"
              value={form.starting_price}
              onChange={(e) => setForm({ ...form, starting_price: e.target.value })}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs uppercase tracking-wide text-ledger/60">Starts</span>
              <input
                type="datetime-local"
                required
                className="input-field"
                value={form.start_time}
                onChange={(e) => setForm({ ...form, start_time: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs uppercase tracking-wide text-ledger/60">Ends</span>
              <input
                type="datetime-local"
                required
                className="input-field"
                value={form.end_time}
                onChange={(e) => setForm({ ...form, end_time: e.target.value })}
              />
            </label>
          </div>

          <div className="flex gap-3 mt-2">
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? 'Saving…' : editingId ? 'Save changes' : 'Create lot'}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm} className="btn-secondary">
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div>
        <p className="font-ledger text-xs tracking-[0.2em] text-brass uppercase mb-2">All lots</p>
        <h2 className="font-display text-2xl mb-6">Manage auctions</h2>

        <div className="card divide-y divide-floor-border">
          {auctions.map((a) => (
            <div key={a.id} className="flex items-center justify-between px-4 py-3 gap-3">
              <div className="min-w-0">
                <p className="text-sm truncate">{a.title}</p>
                <p className="text-xs text-ledger/50 capitalize">{a.status}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => startEdit(a)}
                  disabled={a.status !== 'upcoming'}
                  className="btn-secondary !px-2.5 !py-1 text-xs"
                  title={a.status !== 'upcoming' ? 'Cannot edit a live or ended auction' : ''}
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(a.id)}
                  className="btn-secondary !px-2.5 !py-1 text-xs hover:border-gavel hover:text-gavel-bright"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
          {auctions.length === 0 && <p className="px-4 py-6 text-ledger/50 text-sm">No lots yet.</p>}
        </div>
      </div>
    </div>
  );
}
