import type { HitDescription } from '../physics/describeHit';

export interface TooltipState {
  description: HitDescription;
  x: number;
  y: number;
  /** 'float' sits by the mouse pointer; 'card' is a bottom card for touch screens. */
  mode: 'float' | 'card';
}

const FLOAT_WIDTH = 300;
const FLOAT_OFFSET = 16;

interface InfoTooltipProps {
  tooltip: TooltipState;
  onClose: () => void;
}

// Plain HTML over the canvas, so showing or moving it never redraws the black hole.
export const InfoTooltip = ({ tooltip, onClose }: InfoTooltipProps) => {
  const { description, mode } = tooltip;

  if (mode === 'card') {
    return (
      <div className="info-card" role="dialog" aria-label={description.title}>
        <div className="info-card__header">
          <strong className="info-tooltip__title">{description.title}</strong>
          <button type="button" className="info-card__close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="info-tooltip__body">{description.body}</p>
        <p className="info-tooltip__detail">{description.detail}</p>
      </div>
    );
  }

  // Keep the floating box on screen: flip it to the left or above the pointer near edges.
  const left =
    tooltip.x + FLOAT_OFFSET + FLOAT_WIDTH > window.innerWidth
      ? Math.max(8, tooltip.x - FLOAT_OFFSET - FLOAT_WIDTH)
      : tooltip.x + FLOAT_OFFSET;
  const nearBottom = tooltip.y > window.innerHeight * 0.65;
  const style = nearBottom
    ? { left, bottom: window.innerHeight - tooltip.y + FLOAT_OFFSET, width: FLOAT_WIDTH }
    : { left, top: tooltip.y + FLOAT_OFFSET, width: FLOAT_WIDTH };

  return (
    <div className="info-tooltip" role="tooltip" style={style}>
      <strong className="info-tooltip__title">{description.title}</strong>
      <p className="info-tooltip__body">{description.body}</p>
      <p className="info-tooltip__detail">{description.detail}</p>
    </div>
  );
};
