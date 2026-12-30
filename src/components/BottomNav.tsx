import React from 'react';
import { BookOpen, Home, PlusCircle, Settings } from 'lucide-react';
import { Screen } from '../types';

interface BottomNavProps {
  activeScreen: Screen;
  onNavigate: (screen: Screen) => void;
}

const ITEMS: { id: Screen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'rooms', label: 'Rooms', icon: BookOpen },
  { id: 'add-room', label: 'Add Room', icon: PlusCircle },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeScreen, onNavigate }) => {
  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-topbar)]/95 backdrop-blur border-t border-[var(--border-card)] px-2 pb-[env(safe-area-inset-bottom)]"
      aria-label="Mobile navigation"
    >
      <div className="max-w-lg mx-auto grid grid-cols-4 h-16">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeScreen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors cursor-pointer ${
                isActive ? 'text-[var(--blue-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
