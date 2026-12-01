import BrandMark from './BrandMark';

/** Shown while the free-tier backend wakes up (first visit after it has been idle). */
export default function WakingScreen({ status, onRetry }: { status: 'checking' | 'waking' | 'offline' | 'ready'; onRetry: () => void }) {
  const waking = status === 'waking';
  const offline = status === 'offline';
  return (
    <div className="min-h-screen bg-base-bg dot-grid flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-base-card border border-base-border rounded p-8 text-center animate-rise">
        <div className="flex justify-center mb-5">
          <div className="relative">
            <BrandMark size={44} />
            {!offline && <span className="absolute inset-0 rounded border border-base-accent ping-soft" aria-hidden="true" />}
          </div>
        </div>
        {offline ? (
          <>
            <h1 className="text-lg font-semibold text-base-text">Can't reach the Raksha AI server</h1>
            <p className="text-sm text-base-text2 mt-2">The backend didn't answer. Check your connection, then try again.</p>
            <button onClick={onRetry} className="press mt-6 px-5 py-2.5 rounded bg-base-accent text-base-on-accent font-semibold text-sm">Try again</button>
          </>
        ) : (
          <>
            <h1 className="text-lg font-semibold text-base-text">{waking ? 'Waking up the investigation server' : 'Opening a secure session'}</h1>
            <p className="text-sm text-base-text2 mt-2" aria-live="polite">
              {waking
                ? 'This free demo server sleeps when nobody is using it. It is loading all 150 case graphs now, which takes about a minute the first time.'
                : 'Signing you in…'}
            </p>
            <div className="mt-6 h-1 bg-base-sunken rounded-full overflow-hidden">
              <div className="h-full w-1/3 bg-base-accent rounded-full" style={{ animation: 'waking-bar 1.6s cubic-bezier(0.23,1,0.32,1) infinite' }} />
            </div>
            <style>{'@keyframes waking-bar{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}'}</style>
          </>
        )}
      </div>
    </div>
  );
}
