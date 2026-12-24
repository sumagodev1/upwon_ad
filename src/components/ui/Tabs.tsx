import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

export interface TabsProps<T extends string> {
  tabs: { id: T; label: string; count?: number }[];
  active: T;
  onChange: (id: T) => void;
  rightSlot?: ReactNode;
}

export function Tabs<T extends string>({ tabs, active, onChange, rightSlot }: TabsProps<T>) {
  const stripRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  // The strip scrolls sideways when the tabs do not fit, so keep the current
  // tab in view. Only the strip moves - scrollIntoView would move the page too.
  useEffect(() => {
    const strip = stripRef.current;
    const tab = activeRef.current;
    if (!strip || !tab) return;
    const offset = tab.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollLeft += offset - (strip.clientWidth - tab.clientWidth) / 2;
  }, [active]);

  return (
    <div className="flex items-center justify-between gap-2 border-b hairline">
      <div ref={stripRef} className="flex min-w-0 gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            ref={active === t.id ? activeRef : undefined}
            onClick={() => onChange(t.id)}
            className={cn(
              'relative shrink-0 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors',
              active === t.id
                ? 'text-navy-900 dark:text-cream-100'
                : 'text-charcoal-light dark:text-navy-300 hover:text-charcoal dark:hover:text-cream-100',
            )}
          >
            <span className="flex items-center gap-1.5">
              {t.label}
              {typeof t.count === 'number' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cream-200 dark:bg-navy-800 text-charcoal-light dark:text-navy-300">
                  {t.count}
                </span>
              )}
            </span>
            {active === t.id && <span className="absolute left-2 right-2 bottom-0 h-0.5 bg-orange-500 rounded-t" />}
          </button>
        ))}
      </div>
      {rightSlot && <div className="flex items-center gap-2 pb-2">{rightSlot}</div>}
    </div>
  );
}
