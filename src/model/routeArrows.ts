/**
 * Where the small arrows on a drawn route go: every `every` px along the
 * line, starting `first` px in, each with the way the line runs there (in
 * degrees, 0 = to the right). None closer than `every / 2` to the end, so the
 * last one never sits on the destination's marker.
 */
export function arrowsAlong(points: number[], every: number, first = every / 2): [number, number, number][] {
  const out: [number, number, number][] = [];
  if (every <= 0 || points.length < 4) return out;
  let total = 0;
  for (let i = 2; i < points.length; i += 2)
    total += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  let next = first,
    walked = 0;
  for (let i = 2; i < points.length && next <= total - every / 2; i += 2) {
    const ax = points[i - 2],
      ay = points[i - 1],
      dx = points[i] - ax,
      dy = points[i + 1] - ay;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    while (next <= walked + len && next <= total - every / 2) {
      const t = (next - walked) / len;
      out.push([ax + dx * t, ay + dy * t, (Math.atan2(dy, dx) * 180) / Math.PI]);
      next += every;
    }
    walked += len;
  }
  return out;
}
