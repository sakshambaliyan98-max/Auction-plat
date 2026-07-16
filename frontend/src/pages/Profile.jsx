import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .get('/auth/profile')
      .then(({ data }) => setProfile(data.user))
      .catch(() => setError('Could not load profile.'));
  }, []);

  if (error) return <p className="max-w-md mx-auto px-6 py-16 text-gavel-bright">{error}</p>;
  if (!profile) return <p className="max-w-md mx-auto px-6 py-16 text-ledger/50">Loading…</p>;

  return (
    <div className="max-w-md mx-auto px-6 py-16">
      <p className="font-ledger text-xs tracking-[0.2em] text-brass uppercase mb-2">Account</p>
      <h1 className="font-display text-3xl mb-8">{profile.name}</h1>

      <dl className="card divide-y divide-floor-border">
        <div className="flex justify-between px-5 py-4">
          <dt className="text-ledger/50 text-sm">Email</dt>
          <dd className="text-sm">{profile.email}</dd>
        </div>
        <div className="flex justify-between px-5 py-4">
          <dt className="text-ledger/50 text-sm">Role</dt>
          <dd className="text-sm capitalize">{profile.role}</dd>
        </div>
        <div className="flex justify-between px-5 py-4">
          <dt className="text-ledger/50 text-sm">Member since</dt>
          <dd className="text-sm">{new Date(profile.created_at).toLocaleDateString()}</dd>
        </div>
      </dl>
    </div>
  );
}
