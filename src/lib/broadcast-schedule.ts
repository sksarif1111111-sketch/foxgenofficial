const pad = (value: number) => String(value).padStart(2, "0");

/** datetime-local controls use the browser's wall-clock time, not UTC. */
export function toBroadcastDateTimeInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function broadcastDateTimeToIso(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Choose a valid campaign start time.");
  return date.toISOString();
}
