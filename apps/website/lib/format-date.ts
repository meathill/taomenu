import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);

export function formatDate(value: string): string {
  if (!value) {
    return value;
  }
  const parsed = dayjs.utc(value);
  if (!parsed.isValid()) {
    return value;
  }
  return parsed.format('MMM D, YYYY');
}
