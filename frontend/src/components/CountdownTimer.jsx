// Renders a remaining-time display. Deliberately "dumb" -- it just formats
// whatever `remainingMs` prop it's given. The parent (AuctionDetail) is what
// keeps that value synced to the server's `timerUpdate` socket events, which
// is what guarantees every client shows the same time regardless of local
// clock drift or reconnects.
export default function CountdownTimer({ remainingMs, status }) {
  if (status === 'ended') {
    return <span className="font-ledger text-gavel text-sm tracking-wide">AUCTION CLOSED</span>;
  }
  if (status === 'upcoming') {
    return <span className="font-ledger text-ledger/60 text-sm tracking-wide">NOT YET LIVE</span>;
  }

  const totalSeconds = Math.max(Math.floor((remainingMs ?? 0) / 1000), 0);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');

  const urgent = totalSeconds <= 30;

  return (
    <div className="flex items-center gap-2">
      <span className={`h-2 w-2 rounded-full ${urgent ? 'bg-gavel animate-pulse' : 'bg-won animate-pulse'}`} />
      <span className={`font-ledger text-lg tracking-wider ${urgent ? 'text-gavel' : 'text-ledger'}`}>
        {hours > 0 ? `${pad(hours)}:` : ''}
        {pad(minutes)}:{pad(seconds)}
      </span>
    </div>
  );
}
