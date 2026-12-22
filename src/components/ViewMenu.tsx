import { useEffect, useRef, useState } from 'react';
import { VIEW_PRESETS, type ViewPreset } from '../views';

interface ViewMenuProps {
  onSelect: (preset: ViewPreset) => void;
}

// Floating "Views" button in the top-right corner. Picking a view glides the camera
// there; the black hole only redraws while the camera is gliding.
export const ViewMenu = ({ onSelect }: ViewMenuProps) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // Close on a tap or click anywhere else, or on Escape.
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div className="view-menu" ref={rootRef}>
      <button
        type="button"
        className={`view-menu__button${open ? ' view-menu__button--open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5zm0 11.5a4.5 4.5 0 110-9 4.5 4.5 0 010 9zm0-2.5a2 2 0 100-4 2 2 0 000 4z"
          />
        </svg>
        <span>Views</span>
      </button>
      {open && (
        <ul className="view-menu__list" role="menu">
          {VIEW_PRESETS.map((preset) => (
            <li key={preset.id} role="none">
              <button
                type="button"
                role="menuitem"
                className="view-menu__item"
                onClick={() => {
                  setOpen(false);
                  onSelect(preset);
                }}
              >
                {preset.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
