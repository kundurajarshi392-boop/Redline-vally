export function formatRaceTime(ms: number | null): string {
  if (ms === null || ms < 0 || !Number.isFinite(ms)) return '--:--.--';
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);

  const minStr = String(min);
  const secStr = String(sec).padStart(2, '0');
  const csStr = String(cs).padStart(2, '0');
  return `${minStr}:${secStr}.${csStr}`;
}
