export function dashboardDates(days = 7, now = new Date()) {
  const today = new Date(now.getTime() + 7 * 3600000);
  const to = today.toISOString().slice(0, 10);
  today.setUTCDate(today.getUTCDate() - days + 1);
  return { from: today.toISOString().slice(0, 10), to };
}
