import { WatchlistProvider } from './components/WatchButton';
import { useAuth } from './context/AuthContext';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import AuctionDetail from './pages/AuctionDetail';
import Profile from './pages/Profile';
import AdminPanel from './pages/AdminPanel';

export default function App() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-floor text-ledger">
      <Navbar />
      <WatchlistProvider key={user?.id || 'guest'}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/auctions/:id" element={<AuctionDetail />} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute adminOnly>
              <AdminPanel />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </WatchlistProvider>
    </div>
  );
}

function NotFound() {
  return (
    <div className="max-w-md mx-auto px-6 py-24 text-center">
      <p className="font-display text-4xl mb-2">404</p>
      <p className="text-ledger/60">This lot doesn't exist.</p>
    </div>
  );
}
