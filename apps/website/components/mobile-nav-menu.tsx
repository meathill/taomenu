'use client';

import { ListIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/routing';

export type MobileNavItem = {
  href: '/pricing' | '/blog' | '/about';
  label: string;
};

type MobileNavMenuProps = {
  items: MobileNavItem[];
  loginUrl: string;
  loginLabel: string;
  openLabel: string;
  closeLabel: string;
};

export function MobileNavMenu({
  items,
  loginUrl,
  loginLabel,
  openLabel,
  closeLabel,
}: MobileNavMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isOpen]);

  function handleToggle() {
    setIsOpen((prev) => !prev);
  }

  function handleClose() {
    setIsOpen(false);
  }

  return (
    <div ref={containerRef} className="sm:hidden">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-controls="mobile-nav-panel"
        aria-label={isOpen ? closeLabel : openLabel}
        className="inline-flex size-11 items-center justify-center rounded-xl border border-border text-ink-900 hover:bg-brand-50"
      >
        {isOpen ? (
          <XIcon className="size-5" aria-hidden="true" />
        ) : (
          <ListIcon className="size-5" aria-hidden="true" />
        )}
      </button>

      {isOpen ? (
        <div
          id="mobile-nav-panel"
          className="sm:hidden absolute inset-x-0 top-full z-50 border-b border-border bg-paper-50 px-4 py-3 shadow-lg"
        >
          <nav aria-label="Mobile" className="flex flex-col gap-1">
            {items.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={handleClose}
                className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-ink-900 hover:bg-brand-50"
              >
                {item.label}
              </Link>
            ))}
            <div className="my-1 border-t border-border/80" />
            <a
              href={loginUrl}
              onClick={handleClose}
              className="flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-ink-900 hover:bg-brand-50"
            >
              {loginLabel}
            </a>
          </nav>
        </div>
      ) : null}
    </div>
  );
}
