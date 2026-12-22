import { useRef } from 'react';

interface CodeAreaProps {
	value: string;
	onChange: (value: string) => void;
	label: string;
	readOnly?: boolean;
}

// A plain text editor with line numbers: config files and scripts, no highlighting.
// The textarea scrolls; the numbers follow it.
export default function CodeArea({ value, onChange, label, readOnly = false }: CodeAreaProps) {
	const gutter = useRef<HTMLDivElement>(null);
	const lineCount = value.split('\n').length;

	function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
		// Tab indents instead of leaving the field; Escape then Tab still moves on.
		if (event.key !== 'Tab' || event.shiftKey || readOnly) {
			return;
		}
		event.preventDefault();
		const area = event.currentTarget;
		const { selectionStart, selectionEnd } = area;
		const next = `${value.slice(0, selectionStart)}    ${value.slice(selectionEnd)}`;
		onChange(next);
		requestAnimationFrame(() => area.setSelectionRange(selectionStart + 4, selectionStart + 4));
	}

	function handleScroll(event: React.UIEvent<HTMLTextAreaElement>) {
		if (gutter.current) {
			gutter.current.scrollTop = event.currentTarget.scrollTop;
		}
	}

	return (
		<div className="flex flex-1 min-h-0 font-mono text-xs leading-relaxed">
			<div ref={gutter} className="w-12 shrink-0 overflow-hidden py-3 pr-3 text-right text-base-content/30 select-none tabular-nums" aria-hidden="true">
				{Array.from({ length: lineCount }, (_, index) => <div key={index}>{index + 1}</div>)}
			</div>
			<textarea className="flex-1 min-w-0 resize-none bg-transparent py-3 pr-4 outline-none whitespace-pre overflow-auto text-base-content/85" value={value} spellCheck={false} readOnly={readOnly} aria-label={label} onChange={(event) => onChange(event.target.value)} onKeyDown={handleKeyDown} onScroll={handleScroll} />
		</div>
	);
}
