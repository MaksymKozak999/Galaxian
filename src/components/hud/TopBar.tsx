import type { User } from '@supabase/supabase-js';
import { Orbit, Search, Plus, Settings, User as UserIcon } from 'lucide-react';
import type { GraphViewMode, SyncStatus } from '../../types';

interface TopBarProps {
  viewMode: GraphViewMode;
  onViewModeChange: (mode: GraphViewMode) => void;
  noteCount: number;
  linkCount: number;
  sidebarOpen: boolean;
  settingsOpen: boolean;
  hasActiveFilter: boolean;
  user: User | null;
  syncStatus: SyncStatus;
  onToggleSidebar: () => void;
  onToggleSettings: () => void;
  onCreateNote: () => void;
  onOpenAuth: () => void;
}

export function TopBar({
  viewMode,
  onViewModeChange,
  noteCount,
  linkCount,
  sidebarOpen,
  settingsOpen,
  hasActiveFilter,
  user,
  syncStatus,
  onToggleSidebar,
  onToggleSettings,
  onCreateNote,
  onOpenAuth,
}: TopBarProps) {
  const accountLabel = user
    ? String(user.user_metadata?.full_name ?? user.email ?? 'Account').split(' ')[0]
    : 'Guest';
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-4 py-3 sm:px-6">
      {/* Brand */}
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-white/12 bg-[#08080c]/80 px-3.5 py-2 backdrop-blur-md">
        <Orbit className="h-4 w-4 text-white" strokeWidth={1.6} />
        <span className="text-sm font-medium tracking-[0.14em] text-white uppercase">
          Galaxian
        </span>
        <span className="hidden h-3 w-px bg-white/15 sm:inline-block" />
        <span className="font-mono-code hidden text-[11px] text-white/45 sm:inline-block">
          {noteCount} nodes · {linkCount} links
        </span>
      </div>

      {/* Center view toggle */}
      <nav
        aria-label="Graph layout mode"
        className="pointer-events-auto flex items-center rounded-full border border-white/12 bg-[#08080c]/80 p-1 backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => onViewModeChange('solar')}
          className={`rounded-full px-3 py-1 text-xs font-medium tracking-wide transition ${
            viewMode === 'solar'
              ? 'bg-white text-black'
              : 'text-white/60 hover:text-white'
          }`}
        >
          Solar
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('spiral')}
          className={`rounded-full px-3 py-1 text-xs font-medium tracking-wide transition ${
            viewMode === 'spiral'
              ? 'bg-white text-black'
              : 'text-white/60 hover:text-white'
          }`}
        >
          Spiral
        </button>
      </nav>

      {/* Actions */}
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleSidebar}
          title="Search & filter notes (Ctrl/Cmd + K)"
          className={`relative flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
            sidebarOpen
              ? 'border-white bg-white text-black'
              : 'border-white/12 bg-[#08080c]/80 text-white/70 hover:border-white/30 hover:text-white'
          }`}
        >
          <Search className="h-4 w-4" strokeWidth={1.7} />
          {hasActiveFilter && !sidebarOpen && (
            <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-white" />
          )}
        </button>
        <button
          type="button"
          onClick={onToggleSettings}
          title="Settings"
          className={`flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-md transition ${
            settingsOpen
              ? 'border-white bg-white text-black'
              : 'border-white/12 bg-[#08080c]/80 text-white/70 hover:border-white/30 hover:text-white'
          }`}
        >
          <Settings className="h-4 w-4" strokeWidth={1.7} />
        </button>
        <button
          type="button"
          onClick={onCreateNote}
          title="New note"
          className="flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white px-3.5 text-xs font-medium text-black transition hover:bg-white/85"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span className="hidden sm:inline">Note</span>
        </button>
        <button
          type="button"
          onClick={onOpenAuth}
          title={user ? `Signed in as ${user.email}` : 'Account & Cloud Sync'}
          className="relative flex h-9 items-center gap-2 rounded-full border border-white/12 bg-[#08080c]/80 px-3 text-xs text-white/75 backdrop-blur-md transition hover:border-white/30 hover:text-white"
        >
          {user ? (
            <span
              className={`h-2 w-2 rounded-full ${
                syncStatus === 'syncing'
                  ? 'animate-pulse bg-white'
                  : syncStatus === 'error'
                    ? 'border border-white bg-transparent'
                    : syncStatus === 'offline'
                      ? 'bg-white/35'
                      : 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]'
              }`}
            />
          ) : (
            <UserIcon className="h-3.5 w-3.5" strokeWidth={1.7} />
          )}
          <span className="hidden max-w-[96px] truncate md:inline">
            {accountLabel}
          </span>
        </button>
      </div>
    </header>
  );
}
