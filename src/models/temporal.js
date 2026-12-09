// D-20: provisional DETECTION.temporal contract, not a confirmed Backend schema.
// Only display supplied frame observations and Edge result. Never decide an alarm.
export function normalizeTemporal(value) {
  if (value == null) return { kind: 'missing' };
  const invalid = () => ({ kind: 'invalid' });
  if (typeof value !== 'object' || Array.isArray(value)) return invalid();
  const { frames, result, hit_count, total_frames } = value;
  if (!Array.isArray(frames) || frames.length === 0 || frames.length > 300 ||
      !frames.every(v => v === 0 || v === 1 || typeof v === 'boolean')) return invalid();
  const hits = frames.filter(v => v === 1 || v === true).length;
  if ((hit_count !== undefined && hit_count !== hits) ||
      (total_frames !== undefined && total_frames !== frames.length)) return invalid();
  if (result != null && (typeof result !== 'string' || !['NORMAL','SUSPECTED','WARN','CLEARED'].includes(result))) return invalid();
  return { kind:'ready', frames:frames.map(Number), hits, total:frames.length,
    ratio: hits / frames.length, result:result ?? null };
}
