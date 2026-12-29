import type { CSSProperties } from 'react';

/** M-mask mark traced in brand/mark.svg. */
export function Mark({ size = 26, fill = '#8E5BFF', style }: { size?: number; fill?: string; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 84.4" style={style} aria-hidden="true">
      <path
        fill={fill}
        fillRule="evenodd"
        d="M0.41 0.95 L0.00 82.63 L0.81 83.85 L3.26 84.12 L36.36 58.34 L40.03 57.39 L43.15 57.53 L45.73 58.75 L49.25 63.77 L50.34 63.36 L52.51 59.70 L55.22 57.80 L62.01 57.80 L96.07 83.58 L98.51 84.26 L99.73 83.18 L99.86 1.76 L98.91 0.27 L97.29 0.14 L49.93 23.88 L2.99 0.14 L1.36 0.14Z M20.62 37.86 L21.03 37.45 L23.20 37.31 L29.85 37.45 L35.01 39.21 L38.94 41.66 L41.25 43.83 L43.28 47.08 L44.37 50.07 L44.23 50.47 L40.03 51.97 L36.64 52.10 L31.61 51.15 L28.49 49.80 L26.59 48.44 L24.56 46.40 L22.80 43.96 L21.17 40.30Z M78.83 37.86 L77.88 41.38 L76.26 44.50 L73.95 47.22 L70.56 49.93 L67.57 51.15 L63.64 52.10 L59.97 52.10 L55.77 50.88 L55.22 50.47 L56.04 47.76 L58.48 43.83 L60.24 41.93 L63.36 39.76 L67.16 38.13 L70.83 37.31 L78.43 37.45Z"
      />
    </svg>
  );
}

const paths: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />,
  mask: (
    <>
      <path d="M3 8c3-2 6-2 9 0 3-2 6-2 9 0v3c0 4-3 7-6 7-1.5 0-2.3-1.2-3-2.5C11.3 16.8 10.5 18 9 18c-3 0-6-3-6-7z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="8" cy="11" r="1.4" fill="currentColor" />
      <circle cx="16" cy="11" r="1.4" fill="currentColor" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  send: <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  recv: <path d="M12 4v14M6 12l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  plus: <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  x: <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  gear: (
    <>
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11 12l9-9M17 6l3 3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  back: <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, style }: { name: IconName; size?: number; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={style} aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
