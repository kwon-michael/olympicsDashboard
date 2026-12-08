// Display formatting shared by the Virtualympics pages.

const WHEN = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

/** "Mon 4 Jan, 8:15 pm", in the viewer's own time zone. */
export function formatWhen(iso: string): string {
  return WHEN.format(new Date(iso));
}
