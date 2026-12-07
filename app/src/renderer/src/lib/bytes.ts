/** 1.7 MB style sizes for the Clean up dialog (1 KB = 1024 bytes, like Finder's "on disk" in binary units). */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 KB'
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i += 1
  }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.max(1, Math.round(v))} ${units[i]}`
}
