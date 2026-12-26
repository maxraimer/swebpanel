import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { useEffect, useRef } from 'react';
import { copyText } from '../../utils/clipboard';

export type ConnectionState = 'connecting' | 'open' | 'closed';

export interface TerminalHandle {
	copySelection: () => string;
	clear: () => void;
	focus: () => void;
}

interface TerminalSessionProps {
	cwd: string | null;
	ticket: string | null;
	fontSize: number;
	isActive: boolean;
	onState: (state: ConnectionState, reason?: string) => void;
	onSize: (cols: number, rows: number) => void;
	handleRef: (handle: TerminalHandle | null) => void;
}

// xterm.js wants plain rgb colors; the theme's are oklch, so a canvas converts them.
function themeColor(variable: string, fallback: string): string {
	const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
	const context = document.createElement('canvas').getContext('2d');
	if (!value || !context) {
		return fallback;
	}
	context.fillStyle = value;
	context.fillRect(0, 0, 1, 1);
	const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
	return `rgb(${r}, ${g}, ${b})`;
}

function socketUrl(cols: number, rows: number, cwd: string | null, ticket: string | null): string {
	const params = new URLSearchParams({ cols: String(cols), rows: String(rows) });
	if (cwd) {
		params.set('cwd', cwd);
	}
	if (ticket) {
		params.set('ticket', ticket);
	}
	return `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/terminal?${params.toString()}`;
}

const closeReasons: Record<number, string> = {
	1006: 'З\'єднання обірвалося',
	4001: 'Сесія панелі закінчилась',
};

// One shell: an xterm.js screen connected to /api/terminal. Kept mounted while hidden,
// so switching tabs keeps the session.
export default function TerminalSession({ cwd, ticket, fontSize, isActive, onState, onSize, handleRef }: TerminalSessionProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const terminalRef = useRef<Terminal | null>(null);
	const fitRef = useRef<FitAddon | null>(null);
	// Callbacks change on every render of the page; the connection must not.
	const callbacks = useRef({ onState, onSize });
	useEffect(() => {
		callbacks.current = { onState, onSize };
	});

	useEffect(() => {
		const container = containerRef.current;
		if (!container) {
			return;
		}
		const terminal = new Terminal({
			fontFamily: 'ui-monospace, "JetBrains Mono", "DejaVu Sans Mono", monospace',
			fontSize,
			cursorBlink: true,
			scrollback: 5000,
			theme: {
				background: themeColor('--color-base-300', '#16181d'),
				foreground: themeColor('--color-base-content', '#d4d4d8'),
				cursor: themeColor('--color-primary', '#3b82f6'),
				selectionBackground: 'rgba(59, 130, 246, 0.35)',
			},
		});
		// xterm.js turns Ctrl+V into ^V and reads Ctrl+letter from keyCode, which isn't the letter on a non-Latin layout.
		terminal.attachCustomKeyEventHandler((event) => {
			if (event.type !== 'keydown' || !event.ctrlKey || event.altKey || event.metaKey) {
				return true;
			}
			// Paste: not handled here, so the browser's own paste event reaches xterm.js.
			if (event.code === 'KeyV') {
				return false;
			}
			// Ctrl+C copies while text is selected; with nothing selected it is still the interrupt.
			if (event.code === 'KeyC' && (event.shiftKey || terminal.hasSelection())) {
				if (terminal.hasSelection()) {
					void copyText(terminal.getSelection()).finally(() => terminal.focus());
					terminal.clearSelection();
				}
				return false;
			}
			if (/^Key[A-Z]$/.test(event.code) && !event.shiftKey) {
				event.preventDefault();
				terminal.input(String.fromCharCode(event.code.charCodeAt(3) - 64), true);
				return false;
			}
			return true;
		});
		const fit = new FitAddon();
		terminal.loadAddon(fit);
		terminal.open(container);
		fit.fit();
		terminalRef.current = terminal;
		fitRef.current = fit;

		const socket = new WebSocket(socketUrl(terminal.cols, terminal.rows, cwd, ticket));
		socket.binaryType = 'arraybuffer';
		callbacks.current.onState('connecting');
		callbacks.current.onSize(terminal.cols, terminal.rows);
		const send = (message: object) => {
			if (socket.readyState === WebSocket.OPEN) {
				socket.send(JSON.stringify(message));
			}
		};
		socket.onopen = () => {
			callbacks.current.onState('open');
			terminal.focus();
		};
		socket.onmessage = (event: MessageEvent<ArrayBuffer>) => terminal.write(new Uint8Array(event.data));
		socket.onclose = (event) => {
			const reason = event.reason || closeReasons[event.code] || (event.code === 1000 ? 'Сесію завершено' : 'Не вдалося підключитися');
			terminal.write(`\r\n\x1b[2m[${reason}]\x1b[0m\r\n`);
			callbacks.current.onState('closed', reason);
		};
		const input = terminal.onData((data) => send({ type: 'input', data }));
		const resize = terminal.onResize(({ cols, rows }) => {
			send({ type: 'resize', cols, rows });
			callbacks.current.onSize(cols, rows);
		});
		const observer = new ResizeObserver(() => {
			if (container.offsetParent !== null) {
				fit.fit();
			}
		});
		observer.observe(container);

		return () => {
			observer.disconnect();
			input.dispose();
			resize.dispose();
			socket.onclose = null;
			socket.close();
			terminal.dispose();
			terminalRef.current = null;
		};
		// fontSize is applied below without reconnecting.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [cwd, ticket]);

	useEffect(() => {
		const terminal = terminalRef.current;
		if (terminal) {
			terminal.options.fontSize = fontSize;
			fitRef.current?.fit();
		}
	}, [fontSize]);

	useEffect(() => {
		if (isActive) {
			fitRef.current?.fit();
			terminalRef.current?.focus();
		}
	}, [isActive]);

	useEffect(() => {
		handleRef({
			copySelection: () => terminalRef.current?.getSelection() ?? '',
			clear: () => terminalRef.current?.clear(),
			focus: () => terminalRef.current?.focus(),
		});
		return () => handleRef(null);
	}, [handleRef]);

	return <div ref={containerRef} className={`absolute inset-0 p-2 ${isActive ? '' : 'invisible'}`} />;
}
