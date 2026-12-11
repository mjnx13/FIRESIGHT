import ConsoleIcon from './ConsoleIcon.jsx';

const icons = {
  normal: 'connected',
  offline: 'offline',
  'camera-error': 'camera',
  unknown: 'question',
};

export default function StatusBadge({ status, historical = false }) {
  const tone = historical && status.tone === 'normal' ? 'unknown' : status.tone;

  return (
    <span className={`device-status-badge ${tone}`}>
      <ConsoleIcon name={icons[tone] ?? 'unknown'} />
      <span>{status.label} · {status.code}{historical && ' (마지막 보고)'}</span>
    </span>
  );
}
