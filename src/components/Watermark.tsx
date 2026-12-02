import React from 'react';

interface WatermarkProps {
  visible: boolean;
}

export const Watermark: React.FC<WatermarkProps> = ({ visible }) => {
  return (
    <div
      aria-hidden="true"
      className={`fixed bottom-5 left-4 sm:bottom-6 sm:left-6 z-10 pointer-events-none select-none transition-all duration-300 ease-out ${
        visible
          ? 'opacity-55 translate-y-0 scale-100 visible'
          : 'opacity-0 translate-y-2 scale-95 invisible'
      }`}
    >
      <div className="animate-watermark-float flex flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rotate-45 bg-emerald-600/70 dark:bg-emerald-400/70 shadow-[0_0_8px_rgba(5,150,105,0.45)]" />
          <span className="animate-watermark-shimmer text-xs sm:text-sm font-bold tracking-wide leading-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)] dark:drop-shadow-none">
            أشرف ثابت
          </span>
        </div>
        <span className="animate-watermark-accent block h-[1.5px] w-14 origin-left bg-gradient-to-r from-emerald-600/70 via-teal-500/45 to-transparent dark:from-emerald-400/70 dark:via-teal-400/45" />
      </div>
    </div>
  );
};
