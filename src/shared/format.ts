export function formatUsd(
  value: number | null,
  options: { unavailableLabel?: string; suffix?: string } = {}
): string {
  if (value === null) {
    return options.unavailableLabel ?? 'unavailable';
  }

  const formatted = value > 0 && value < 0.01 ? '<$0.01' : `$${value.toFixed(2)}`;
  return options.suffix ? `${formatted} ${options.suffix}` : formatted;
}

export function formatShortDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(date);
}

export function formatAudioDuration(value: number): string {
  const seconds = Math.max(0, Math.round(value / 1000));
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes <= 0) {
    return `${remainingSeconds}s`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}
