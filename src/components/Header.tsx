import React from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { AdvisorLogo } from './AdvisorLogo';

interface HeaderProps {
  onOpenMenu: () => void;
  onNewChat: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMenu,
  onNewChat,
  isDark,
  onToggleTheme,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800 transition-colors">
      {/* Slim dual-color top accent strip */}
      <div className="h-[3px] w-full flex" aria-hidden="true">
        <div className="w-1/2 bg-emerald-600" />
        <div className="w-1/2 bg-sky-700" />
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-3">
        {/* Right side (RTL start): Menu button + Logo + Title */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            onClick={onOpenMenu}
            type="button"
            className="flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer flex-shrink-0"
            aria-label="فتح القائمة الجانبية والخيارات"
            title="فتح القائمة الجانبية والخيارات"
          >
            <Menu className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <span>القائمة</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden bg-white border border-slate-200 dark:border-slate-700 shadow-2xs flex items-center justify-center p-0.5 flex-shrink-0">
              <AdvisorLogo className="w-full h-full object-contain" />
            </div>
            <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-sky-950 dark:text-slate-100 truncate">
              مستشارك التأميني الذكي
            </h1>
          </div>
        </div>

        {/* Left side (RTL end): Theme toggle + New Chat */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            title={isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي'}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>نهاري</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-sky-800" />
                <span>ليلي</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNewChat}
            className="bg-sky-800 hover:bg-sky-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-2xs cursor-pointer"
            title="بدء محادثة جديدة"
          >
            محادثة جديدة
          </button>
        </div>
      </div>
    </header>
  );
};
