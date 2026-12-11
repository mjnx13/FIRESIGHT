const paths = {
  brand: 'M12 2 22 12 12 22 2 12Z M12 7l5 5-5 5-5-5Z',
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  monitoring: 'M2 12h4l3-7 5 14 3-7h5',
  events: 'M4 5h16v15H4z M8 3v4m8-4v4 M8 11h8m-8 4h5',
  devices: 'M6 6h12v12H6z M10 10h4v4h-4z M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3',
  analytics: 'M3 3v17h18 M7 15l4-5 4 2 5-7',
  fire: 'M13 2c1 4-1 6 1 8 1-1 2-3 2-4 3 3 5 6 4 10a8 8 0 0 1-16-1c0-3 2-6 5-9-1 3 0 5 1 6 2-3 1-6 3-10Z',
  smoke: 'M3 17h14a4 4 0 1 0-1-8 5 5 0 0 0-9 2 3 3 0 0 0-3 3 M5 20h12',
  connected: 'M4 12l5 5L20 6',
  offline: 'M5 19 19 5 M7 6a8 8 0 0 1 11 11 M17 18A8 8 0 0 1 6 7',
  camera: 'M3 7h12v11H3z M15 11l6-3v9l-6-3',
  question: 'M9.2 8.5a3 3 0 1 1 4.6 2.6c-1.3.7-1.8 1.3-1.8 2.9 M12 17v.2 M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
  unknown: 'M12 3 22 20H2z M12 9v5m0 3v.1',
};

export default function ConsoleIcon({ name }) {
  return (
    <svg className="console-icon" viewBox="0 0 24 24" width="18" height="18"
      fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={paths[name] ?? paths.unknown} />
    </svg>
  );
}
