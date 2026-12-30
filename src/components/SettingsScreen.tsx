import React, { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  HardDrive,
  LogOut,
  RefreshCw,
  User,
} from 'lucide-react';
import { SyncState, UserProfile } from '../types';
import { isCloudConfigured } from '../lib/supabase';

interface SettingsScreenProps {
  user: UserProfile;
  displayName: string;
  newGroupsPerDay: number;
  onUpdateProfile: (name: string, newGroupsPerDay: number) => void;
  onSignOut: () => void;
  syncState: SyncState;
  pendingOpsCount: number;
  onRetrySync: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  user,
  displayName,
  newGroupsPerDay,
  onUpdateProfile,
  onSignOut,
  syncState,
  pendingOpsCount,
  onRetrySync,
  canInstallPwa,
  onInstallPwa,
}) => {
  const [nameInput, setNameInput] = useState(displayName);
  const [limitInput, setLimitInput] = useState(String(newGroupsPerDay));
  const [savedNotice, setSavedNotice] = useState(false);

  function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    const parsedLimit = Math.max(0, Math.min(20, Number(limitInput) || 0));
    setLimitInput(String(parsedLimit));
    onUpdateProfile(trimmed, parsedLimit);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--text-main)] tracking-tight">Settings</h1>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">
          Manage your profile, cloud sync, and app installation.
        </p>
      </div>

      {/* Profile Card */}
      <form
        onSubmit={handleSaveName}
        className="app-card p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <User className="w-5 h-5 text-[var(--blue-primary)]" />
          <h2 className="text-base font-bold text-[var(--text-main)]">Profile</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#111c33] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              New Groups Per Day
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-[#111c33] focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Signed-in Email
            </label>
            <input
              type="text"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-100 bg-slate-50 text-sm text-slate-500"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
              <CheckCircle2 className="w-4 h-4" />
              Profile updated
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="px-4 py-2 rounded-[10px] bg-[var(--blue-primary)] hover:opacity-95 text-white text-sm font-semibold cursor-pointer"
          >
            Save Changes
          </button>
        </div>
      </form>

      {/* Cloud Sync Card */}
      <div className="app-card p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {isCloudConfigured ? (
              <Cloud className="w-5 h-5 text-[#2563eb]" />
            ) : (
              <HardDrive className="w-5 h-5 text-slate-500" />
            )}
            <h2 className="text-base font-bold text-[#111c33]">Automatic Sync</h2>
          </div>
          <span
            className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
              syncState === 'error'
                ? 'bg-red-50 text-red-600'
                : syncState === 'offline'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {isCloudConfigured
              ? syncState === 'syncing'
                ? 'Syncing...'
                : syncState === 'error'
                  ? 'Sync Error'
                  : syncState === 'offline'
                    ? 'Offline'
                    : 'Synced'
              : 'Local Mode'}
          </span>
        </div>

        <p className="text-sm text-slate-600">
          {isCloudConfigured
            ? 'All rooms, schedules, and review history save and sync automatically across your devices.'
            : 'Running in Local Account Mode. Add your free Supabase URL and Anon Key in .env to enable cross-device cloud sync.'}
        </p>

        {pendingOpsCount > 0 && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs font-medium text-amber-700">
              {pendingOpsCount} unsynced change(s) queued safely
            </span>
            <button
              type="button"
              onClick={onRetrySync}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Now
            </button>
          </div>
        )}
      </div>

      {/* PWA Install Card */}
      {canInstallPwa && (
        <div className="app-card p-5 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[var(--text-main)]">Install App</h2>
            <p className="text-sm text-[var(--text-secondary)] mt-0.5">
              Install TryHackMe Study Review on your home screen or desktop.
            </p>
          </div>
          <button
            type="button"
            onClick={onInstallPwa}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[var(--sidebar-top)] hover:opacity-95 text-white text-sm font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Install
          </button>
        </div>
      )}

      {/* Sign Out */}
      <div className="app-card p-5 sm:p-6 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-main)]">Account Session</h2>
          <p className="text-sm text-[var(--text-secondary)] mt-0.5">
            Sign out of {user.email} on this device.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[var(--pill-overdue-bg)] hover:opacity-90 text-[var(--pill-overdue-text)] text-sm font-semibold cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );
};
