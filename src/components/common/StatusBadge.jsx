const ICONS = { normal:'●', offline:'○', 'device-error':'!', 'camera-error':'▣', 'ai-error':'!', warning:'△', unknown:'?' };
export default function StatusBadge({ status, historical = false }) {
  const tone = historical && status.tone === 'normal' ? 'unknown' : status.tone;
  return <span className={`device-status-badge ${tone}`}>
    <span aria-hidden="true" className="device-status-symbol">{ICONS[tone] ?? '!'}</span>
    {status.label} · {status.code}{historical && ' (마지막 보고)'}
  </span>;
}
