import { useRef, useState } from 'react';

const length = 6;

interface TotpInputProps {
	onComplete?: (code: string) => void;
	onChange?: (code: string, isComplete: boolean) => void;
	hasError?: boolean;
	autoFocus?: boolean;
}

// Six one-digit boxes for a TOTP code:
// - typing a digit moves to the next box, Backspace in an empty box goes back and clears the previous one;
// - arrows move between boxes, pasting or autofilling a code fills all boxes at once;
// - onComplete fires as soon as all six digits are entered.
// To clear it after a wrong code, re-mount it with a new `key`.
export default function TotpInput({ onComplete, onChange, hasError = false, autoFocus = false }: TotpInputProps) {
	const [digits, setDigits] = useState<string[]>(() => Array.from({ length }, () => ''));
	const inputs = useRef<(HTMLInputElement | null)[]>([]);

	function focus(index: number) {
		inputs.current[Math.max(0, Math.min(length - 1, index))]?.focus();
	}

	function update(next: string[]) {
		setDigits(next);
		const code = next.join('');
		const isComplete = next.every((digit) => digit !== '');
		onChange?.(code, isComplete);
		if (isComplete) {
			onComplete?.(code);
		}
	}

	// Writes digits starting at `start` (one typed digit, or a whole pasted/autofilled code).
	function fill(start: number, text: string) {
		const incoming = text.replace(/\D/g, '');
		if (incoming === '') {
			return;
		}
		const next = [...digits];
		let index = start;
		for (const digit of incoming) {
			if (index >= length) {
				break;
			}
			next[index] = digit;
			index++;
		}
		update(next);
		focus(index);
	}

	function handleChange(index: number, value: string) {
		// Typing into a box that already has a digit gives "old + new" or "new + old" depending on the caret:
		// drop the old digit and keep the new one. Longer values are a pasted or autofilled code.
		const previous = digits[index];
		if (previous && value.length === 2) {
			const oldAt = value.indexOf(previous);
			fill(index, value.slice(0, oldAt) + value.slice(oldAt + 1));
			return;
		}
		fill(index, value);
	}

	function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
		if (event.key === 'Backspace') {
			event.preventDefault();
			const next = [...digits];
			if (digits[index]) {
				next[index] = '';
				update(next);
			} else if (index > 0) {
				next[index - 1] = '';
				update(next);
				focus(index - 1);
			}
		} else if (event.key === 'Delete') {
			event.preventDefault();
			update(digits.map((digit, i) => (i === index ? '' : digit)));
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			focus(index - 1);
		} else if (event.key === 'ArrowRight') {
			event.preventDefault();
			focus(index + 1);
		}
	}

	function handlePaste(index: number, event: React.ClipboardEvent<HTMLInputElement>) {
		event.preventDefault();
		fill(index, event.clipboardData.getData('text'));
	}

	return (
		<div role="group" aria-label="Код із 6 цифр" className={`flex gap-2 ${hasError ? 'animate-[totp-shake_300ms_ease-in-out]' : ''}`}>
			{digits.map((digit, index) => (
				<input key={index} ref={(element) => { inputs.current[index] = element; }} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" maxLength={length} value={digit} aria-label={`Цифра ${index + 1} з ${length}`} autoFocus={autoFocus && index === 0} className={`input w-11 h-12 px-0 text-center font-mono text-xl bg-base-300 ${index === 3 ? 'ml-2' : ''} ${hasError ? 'input-error' : ''}`} onChange={(event) => handleChange(index, event.target.value)} onKeyDown={(event) => handleKeyDown(index, event)} onPaste={(event) => handlePaste(index, event)} />
			))}
		</div>
	);
}
