import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="border-b border-floor-border bg-floor/95 backdrop-blur sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link to="/" className="font-display text-xl tracking-tight text-ledger">
          The Floor
        </Link>

        <nav className="flex items-center gap-6 text-sm">
          <Link to="/" className="hover:text-brass transition-colors">
            Auctions
          </Link>

          {user ? (
            <>
              {isAdmin && (
                <Link to="/admin" className="hover:text-brass transition-colors">
                  Admin
                </Link>
              )}
              <Link to="/profile" className="hover:text-brass transition-colors">
                {user.name}
              </Link>
              <button onClick={handleLogout} className="btn-secondary !px-3 !py-1.5 text-xs">
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="hover:text-brass transition-colors">
                Log in
              </Link>
              <Link to="/register" className="btn-primary !px-3 !py-1.5 text-xs">
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
