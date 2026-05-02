const ISTANBUL_TIME_ZONE = 'Europe/Istanbul';
const TR_LOCALE = 'tr-TR';

function parseDate(value: string): Date | null {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatIstanbulTime(value: string): string {
  const date = parseDate(value);
  if (!date) return value;

  return new Intl.DateTimeFormat(TR_LOCALE, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ISTANBUL_TIME_ZONE,
  }).format(date);
}

export function formatIstanbulDateTime(value: string): string {
  const date = parseDate(value);
  if (!date) return value;

  return new Intl.DateTimeFormat(TR_LOCALE, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: ISTANBUL_TIME_ZONE,
  }).format(date);
}