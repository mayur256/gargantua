import type { ScreenLabel } from '../physics/findLabels';

interface InfoLabelsProps {
  labels: ScreenLabel[];
  onSelect: (label: ScreenLabel) => void;
}

// Small named dots over each part of the black hole. Their positions come from
// tracing rays, so they sit on the lensed image you actually see.
export const InfoLabels = ({ labels, onSelect }: InfoLabelsProps) => (
  <>
    {labels.map((label) => (
      <button
        key={label.id}
        type="button"
        className="info-label"
        style={{ left: label.x, top: label.y }}
        onClick={() => onSelect(label)}
      >
        <span className="info-label__dot" aria-hidden="true" />
        <span className="info-label__name">{label.name}</span>
      </button>
    ))}
  </>
);

interface InfoToggleProps {
  on: boolean;
  onToggle: () => void;
}

export const InfoToggle = ({ on, onToggle }: InfoToggleProps) => (
  <button
    type="button"
    className={`info-toggle${on ? ' info-toggle--on' : ''}`}
    onClick={onToggle}
    aria-pressed={on}
    aria-label={on ? 'Hide labels' : 'Show labels for each part of the black hole'}
    title={on ? 'Hide labels' : 'Show labels'}
  >
    i
  </button>
);
