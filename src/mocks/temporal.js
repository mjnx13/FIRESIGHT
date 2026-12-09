// Synthetic observations only; no real AI measurement or Frontend alarm decision.
export function mockTemporal(type) {
  if (type === 'fire') return { frames:[1,1,0,1,1,1,0,1,1,1], hit_count:8, total_frames:10, result:'WARN' };
  if (type === 'smoke') return { frames:[1,0,1,1,0,1,1,0,1,1], hit_count:7, total_frames:10, result:'WARN' };
  return null;
}
