export default function StatusBadge({ status, historical = false }) {
  const tone = historical && status.tone === 'normal' ? 'unknown' : status.tone;
  return <span className={`device-status-badge ${tone}`}>
    <span aria-hidden="true" className="device-status-dot" />
    {status.label} · {status.code}{historical && ' (마지막 보고)'}
  </span>;
}
