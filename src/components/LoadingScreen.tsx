export type LoadState = 'loading-sky' | 'drawing' | 'ready' | 'sky-error' | 'no-webgl';

const MESSAGES: Record<Exclude<LoadState, 'ready'>, { title: string; detail: string }> = {
  'loading-sky': {
    title: 'Loading the sky…',
    detail: 'Fetching the star field that the black hole bends.',
  },
  drawing: {
    title: 'Drawing the black hole…',
    detail: 'Tracing light around the event horizon. Slower machines take a few seconds.',
  },
  'sky-error': {
    title: "Couldn't load the sky",
    detail: 'Check your connection, then reload the page.',
  },
  'no-webgl': {
    title: "This browser can't draw the black hole",
    detail: 'It needs WebGL. Try turning on hardware acceleration, or open the page in another browser.',
  },
};

interface LoadingScreenProps {
  state: LoadState;
}

// Covers the black canvas until the first frame is drawn, then fades away.
export const LoadingScreen = ({ state }: LoadingScreenProps) => {
  const ready = state === 'ready';
  const failed = state === 'sky-error' || state === 'no-webgl';
  const message = ready ? null : MESSAGES[state];
  return (
    <div
      className={`loading-screen${ready ? ' loading-screen--done' : ''}`}
      role="status"
      aria-live="polite"
      aria-hidden={ready}
    >
      {message && (
        <div className="loading-screen__content">
          {!failed && <div className="loading-screen__spinner" aria-hidden="true" />}
          <strong className="loading-screen__title">{message.title}</strong>
          <p className="loading-screen__detail">{message.detail}</p>
        </div>
      )}
    </div>
  );
};
