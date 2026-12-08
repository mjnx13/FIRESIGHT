
export default function StatusCard({
  label,
  value,
  note,
  tone = "",
  known = true,
}) {
  return (
    <div className="kpi-card">
      <span>{label}</span>

      <strong className={tone}>
        {known ? value ?? "—" : "—"}
      </strong>

      {note && (
        <small className="component-note">
          {note}
        </small>
      )}
    </div>
  );
}
