export function formatSince(since: string): string {
	const totalMinutes = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60_000));

	const days = Math.floor(totalMinutes / (24 * 60));
	const hours = Math.floor(totalMinutes / 60) % 24;
	const minutes = totalMinutes % 60;

	if (totalMinutes === 0) {
		return 'щойно';
	}
	return days > 0 ? `${days} дн. ${hours} год.` : hours > 0 ? `${hours} год. ${minutes} хв.` : `${minutes} хв.`;
}

function isSameDay(a: Date, b: Date) {
	return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// "сьогодні, 11:24", "вчора, 09:10", "16.12.2026 03:00".
export function formatDateTime(iso: string): string {
	const date = new Date(iso);
	const now = new Date();
	const time = date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
	if (isSameDay(date, now)) {
		return `сьогодні, ${time}`;
	}
	const yesterday = new Date(now);
	yesterday.setDate(now.getDate() - 1);
	if (isSameDay(date, yesterday)) {
		return `вчора, ${time}`;
	}
	return `${date.toLocaleDateString('uk-UA')} ${time}`;
}

export function formatDate(iso: string): string {
	return new Date(iso).toLocaleDateString('uk-UA');
}

// Decimal units, like disk vendors and `df -H`: 1 ГБ = 1 000 000 000 байт.
export function formatBytes(bytes: number): string {
	const units = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'];
	let value = bytes;
	let unit = 0;
	while (value >= 1000 && unit < units.length - 1) {
		value /= 1000;
		unit++;
	}
	const digits = value >= 100 || unit === 0 ? 0 : 1;
	return `${value.toFixed(digits)} ${units[unit]}`;
}

// "через 3 дн.", "2 год. тому".
export function formatRelative(iso: string): string {
	const diff = new Date(iso).getTime() - Date.now();
	const text = formatSince(new Date(Date.now() - Math.abs(diff)).toISOString());
	if (text === 'щойно') {
		return text;
	}
	return diff > 0 ? `через ${text}` : `${text} тому`;
}
