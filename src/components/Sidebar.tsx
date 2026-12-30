import React from 'react';
import { BookOpen, Home, Plus, Settings } from 'lucide-react';
import { Screen } from '../types';
import { Logo } from './Logo';

interface SidebarProps {
  activeScreen: Screen;
  onNavigate: (screen: Screen) => void;
}

const NAV_ITEMS: { id: Screen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'rooms', label: 'Rooms', icon: BookOpen },
  { id: 'add-room', label: 'Add Room', icon: Plus },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ activeScreen, onNavigate }) => {
  return (
    <aside
      style={{
        background: 'linear-gradient(to bottom, var(--sidebar-top), var(--sidebar-bottom))',
      }}
      className="hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 text-white relative overflow-hidden select-none"
    >
      {/* Top Brand */}
      <div className="px-5 pt-6 pb-7 flex items-center gap-3">
        <Logo size="md" variant="light" />
        <div className="leading-tight">
          <div className="font-bold text-sm tracking-tight text-white">TryHackMe</div>
          <div className="text-xs font-semibold text-[var(--chart-bar)]">Study Review</div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="px-3 space-y-1.5 flex-1 relative z-10" aria-label="Main navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive =
            activeScreen === id ||
            ((activeScreen === 'review' || activeScreen === 'results') && id === 'rooms');
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-[6px] text-sm font-medium transition-all cursor-pointer ${
                isActive
                  ? 'bg-[var(--sidebar-active)] text-white shadow-sm'
                  : 'text-white/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom motivational accent & subtle mountain silhouette */}
      <div className="relative pt-12 pb-6 px-5 mt-auto">
        <p
          style={{ color: 'var(--note-gold)' }}
          className="font-handwritten text-2xl -rotate-3 relative z-10"
        >
          Keep going!
        </p>
        <svg
          viewBox="0 0 240 80"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute bottom-0 left-0 w-full h-20 opacity-20 pointer-events-none"
          aria-hidden="true"
        >
          <path d="M0 80L65 28L125 65L175 18L240 80H0Z" fill="#334155" />
          <path d="M90 80L155 34L220 80H90Z" fill="#475569" />
        </svg>
      </div>
    </aside>
  );
};
