// navigator.clipboard exists only on HTTPS and localhost. The panel is often opened by IP over plain HTTP,
// where it is undefined: a hidden textarea and execCommand do the copy there.
export async function copyText(text: string): Promise<void> {
	if (typeof navigator.clipboard !== 'undefined') {
		return navigator.clipboard.writeText(text);
	}
	const area = document.createElement('textarea');
	area.value = text;
	area.setAttribute('readonly', '');
	area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
	document.body.append(area);
	area.select();

	const isCopied = document.execCommand('copy');
	area.remove();
	if (!isCopied) {
		throw new Error('Не вдалося скопіювати');
	}
}
