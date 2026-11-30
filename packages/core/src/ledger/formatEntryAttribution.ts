const timestamp = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });

export function formatEntryAttribution(
  entry: { recorded_by: string | null; recorded_at: string },
  members: readonly { user_id: string; display_name: string }[],
  action = 'Recorded'
) {
  const recorder = members.find(member => member.user_id === entry.recorded_by)?.display_name;
  const time = timestamp.format(new Date(entry.recorded_at));
  return recorder ? `${action} by ${recorder} on ${time}` : `${action} on ${time} · Recorder unavailable`;
}
