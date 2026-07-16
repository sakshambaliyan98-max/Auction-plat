import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState([]);

  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors([]);
    setLoading(true);
    try {
      await register(name, email, password);
      showToast('Account created. Welcome to the floor.', 'success');
      navigate('/');
    } catch (err) {
      const apiErrors = err.response?.data?.errors;
      setErrors(apiErrors || [err.response?.data?.error || 'Registration failed.']);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <p className="font-ledger text-xs tracking-[0.2em] text-brass uppercase mb-2">Registration</p>
        <h1 className="font-display text-3xl mb-8">Join the floor</h1>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {errors.length > 0 && (
            <div className="text-sm text-gavel-bright bg-gavel/10 border border-gavel/30 rounded-sm px-3 py-2">
              {errors.map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </div>
          )}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Full name</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="Ada Lovelace"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-field"
              placeholder="you@example.com"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wide text-ledger/60">Password</span>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-field"
              placeholder="At least 8 characters"
            />
          </label>

          <button type="submit" disabled={loading} className="btn-primary mt-2">
            {loading ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="text-sm text-ledger/60 mt-6">
          Already registered?{' '}
          <Link to="/login" className="text-brass hover:text-brass-bright">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
