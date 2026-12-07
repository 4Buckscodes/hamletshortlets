/**
 * The coming weekend as check-in and check-out dates (YYYY-MM-DD), given today's date in Lagos.
 * Mon–Thu and Sunday point at the next Friday to Sunday. Friday gives this Friday to Sunday,
 * and Saturday gives today to Sunday, so the check-in is never in the past.
 */
export function upcomingWeekend(todayIso: string): { checkIn: string; checkOut: string } {
  const today = new Date(`${todayIso}T00:00:00Z`);
  const day = today.getUTCDay(); // 0 = Sunday … 6 = Saturday
  const toFriday = day === 0 ? 5 : (5 - day + 7) % 7;
  const start = day === 6 ? 0 : toFriday;
  const end = day === 6 ? 1 : toFriday + 2;
  const shift = (days: number) => {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  return { checkIn: shift(start), checkOut: shift(end) };
}
