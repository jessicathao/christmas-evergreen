const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** The countdown line for a moment, by the calendar of the computer it runs on. */
export function countdown(now: Date): string {
  const year = now.getFullYear()
  const isDecember = now.getMonth() === 11

  if (isDecember && now.getDate() === 25) {
    return '🎅 Merry Christmas · Giáng sinh vui vẻ! 🎄'
  }

  if (isDecember && now.getDate() === 24) {
    const left = Math.ceil((new Date(year, 11, 25).getTime() - now.getTime()) / MINUTE)
    const hours = Math.floor(left / 60)
    const minutes = left % 60

    return `🎅 ${hours > 0 ? `${hours}h ` : ''}${minutes}m to Christmas 🎁`
  }

  // Whole calendar days, counted in UTC so a daylight saving change can't add or drop one.
  const target = isDecember && now.getDate() > 25 ? year + 1 : year
  const days = Math.round((Date.UTC(target, 11, 25) - Date.UTC(year, now.getMonth(), now.getDate())) / DAY)

  return `🎄 ${days} days to Christmas 🎁`
}
