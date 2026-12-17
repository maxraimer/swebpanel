export function formatSince(since: string): string {
	const totalMinutes = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60_000));

	const days = Math.floor(totalMinutes / (24 * 60));
	const hours = Math.floor(totalMinutes / 60) % 24;
	const minutes = totalMinutes % 60;

	return days > 0 ? `${days} дн. ${hours} год.` : hours > 0 ? `${hours} год. ${minutes} хв.` : `${minutes} хв.`;
}
