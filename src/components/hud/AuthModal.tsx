import type { User } from '@supabase/supabase-js';
import { Cloud, CloudOff, LogOut, RefreshCw, X } from 'lucide-react';
import { isSupabaseConfigured } from '../../lib/supabase';
import type { SyncStatus } from '../../types';

interface AuthModalProps {
  open: boolean;
  user: User | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: string | null;
  onClose: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.8 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.51Z"
      />
      <path
        fill="currentColor"
        opacity="0.72"
        d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.97-3.46.97-2.66 0-4.91-1.8-5.72-4.21H2.87v2.64A10 10 0 0 0 12 22Z"
      />
      <path
        fill="currentColor"
        opacity="0.52"
        d="M6.28 13.73A6 6 0 0 1 5.96 12c0-.6.11-1.18.32-1.73V7.63H2.87A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.37l3.21-2.64Z"
      />
      <path
        fill="currentColor"
        opacity="0.88"
        d="M12 6.06c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.99 14.76 2 12 2a10 10 0 0 0-9.13 5.63l3.41 2.64c.81-2.41 3.06-4.21 5.72-4.21Z"
      />
    </svg>
  );
}

const STATUS_LABELS: Record<SyncStatus, string> = {
  local: 'Local only (Guest)',
  idle: 'Ready to sync',
  syncing: 'Syncing with cloud...',
  synced: 'Synced',
  offline: 'Offline — saved locally',
  error: 'Sync error',
};

export function AuthModal({
  open,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  onClose,
  onSignInGoogle,
  onSignOut,
  onSyncNow,
}: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account and cloud sync"
        className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#07070b] p-6 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="font-mono-code text-[10px] tracking-[0.2em] text-white/40 uppercase">
              Cloud Sync
            </p>
            <h2 className="mt-1 text-lg font-medium tracking-tight">
              {user ? 'Your Account' : 'Sync your galaxy'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 transition hover:bg-white/10 hover:text-white"
            title="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              {user.user_metadata?.avatar_url ? (
                <img
                  src={String(user.user_metadata.avatar_url)}
                  alt=""
                  className="h-10 w-10 rounded-full border border-white/20 grayscale"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-sm font-medium">
                  {(user.email?.[0] ?? 'U').toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {String(user.user_metadata?.full_name ?? user.email ?? 'Signed in')}
                </div>
                <div className="font-mono-code truncate text-[11px] text-white/45">
                  {user.email}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-white/75">
                  {syncStatus === 'offline' ? (
                    <CloudOff className="h-3.5 w-3.5 text-white/50" />
                  ) : (
                    <Cloud className="h-3.5 w-3.5 text-white/80" />
                  )}
                  {STATUS_LABELS[syncStatus]}
                </span>
                {lastSyncedAt && (
                  <span className="font-mono-code text-[10px] text-white/35">
                    {new Date(lastSyncedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                )}
              </div>
              {syncError && (
                <p className="font-mono-code mt-2 text-[10px] break-words text-white/55">
                  {syncError}
                </p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onSyncNow}
                disabled={syncStatus === 'syncing' || syncStatus === 'offline'}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white py-2 text-xs font-medium text-black transition hover:bg-white/85 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    syncStatus === 'syncing' ? 'animate-spin' : ''
                  }`}
                />
                Sync now
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center justify-center gap-1.5 rounded-full border border-white/15 px-4 py-2 text-xs text-white/75 transition hover:border-white/40 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            <p className="text-xs leading-relaxed text-white/55">
              Sign in with Google to synchronize your notes across devices via
              Supabase. Your local IndexedDB vault continues working offline in
              Guest Mode.
            </p>

            {isSupabaseConfigured ? (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="flex w-full items-center justify-center gap-2.5 rounded-full bg-white py-2.5 text-xs font-medium text-black transition hover:bg-white/85"
              >
                <GoogleIcon />
                Continue with Google
              </button>
            ) : (
              <div className="rounded-xl border border-dashed border-white/20 bg-white/[0.02] p-3.5">
                <p className="font-mono-code text-[10px] tracking-wide text-white/70 uppercase">
                  Supabase not configured
                </p>
                <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
                  Add <code className="font-mono-code text-white/75">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono-code text-white/75">VITE_SUPABASE_ANON_KEY</code> to{' '}
                  <code className="font-mono-code text-white/75">.env.local</code> (or GitHub
                  Secrets) and run <code className="font-mono-code text-white/75">supabase/schema.sql</code>{' '}
                  to enable Google sign-in.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full border border-white/15 py-2 text-xs text-white/70 transition hover:border-white/35 hover:text-white"
            >
              Continue as Guest
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
