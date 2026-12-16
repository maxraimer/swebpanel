import { TbCopy, TbEraser, TbMaximize, TbPlus, TbTerminal2, TbTextDecrease, TbTextIncrease, TbX } from 'react-icons/tb';

// Static mock data: the page is design-only for now, there is no backend connection yet.
const sessions = [
	{ id: 1, title: 'root@server', isActive: true },
	{ id: 2, title: 'deploy@server', isActive: false },
];

type Line =
	| { kind: 'command'; cwd: string; text: string }
	| { kind: 'output'; text: string; tone?: 'muted' | 'success' | 'warning' | 'error' };

const lines: Line[] = [
	{ kind: 'output', text: 'Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-49-generic x86_64)', tone: 'muted' },
	{ kind: 'output', text: 'Last login: Tue Dec 15 17:42:10 2026 from 10.0.0.12', tone: 'muted' },
	{ kind: 'command', cwd: '~', text: 'systemctl status nginx --no-pager' },
	{ kind: 'output', text: '● nginx.service - A high performance web server and a reverse proxy server' },
	{ kind: 'output', text: '     Active: active (running) since Mon 2026-12-14 09:12:33 UTC; 1 day 8h ago', tone: 'success' },
	{ kind: 'output', text: '   Main PID: 1042 (nginx)' },
	{ kind: 'command', cwd: '~', text: 'cd /var/www && ls' },
	{ kind: 'output', text: 'api.example.com  example.com  html  staging.example.com' },
	{ kind: 'command', cwd: '/var/www', text: 'df -h /' },
	{ kind: 'output', text: 'Filesystem      Size  Used Avail Use% Mounted on' },
	{ kind: 'output', text: '/dev/sda1        80G   61G   19G  77% /', tone: 'warning' },
	{ kind: 'command', cwd: '/var/www', text: 'cat /etc/shadow' },
	{ kind: 'output', text: 'cat: /etc/shadow: Permission denied', tone: 'error' },
];

const toneClass = {
	muted: 'text-base-content/50',
	success: 'text-success',
	warning: 'text-warning',
	error: 'text-error',
};

function Prompt({ cwd }: { cwd: string }) {
	return (
		<>
			<span className="text-success">root@server</span>
			<span className="text-base-content/50">:</span>
			<span className="text-info">{cwd}</span>
			<span className="text-base-content/50">$ </span>
		</>
	);
}

function TerminalLine({ line }: { line: Line }) {
	if (line.kind === 'command') {
		return (
			<div>
				<Prompt cwd={line.cwd} />
				{line.text}
			</div>
		);
	}
	return <div className={line.tone ? toneClass[line.tone] : ''}>{line.text}</div>;
}

export default function TerminalPage() {
	return (
		<div className="bg-base-200 border-base-300 rounded-box h-full border p-4 flex flex-col min-h-0">
			<div className="flex flex-col flex-1 min-h-0 rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
				<div className="flex items-center gap-2 px-2 pt-2 bg-base-200/60">
					<div role="tablist" className="flex items-center gap-1 min-w-0 overflow-x-auto">
						{sessions.map((session) => (
							<div key={session.id} role="tab" aria-selected={session.isActive} className={`group flex shrink-0 items-center gap-2 w-48 h-10 pl-3 pr-1 rounded-t-field text-sm cursor-pointer ${session.isActive ? 'bg-base-300 text-base-content' : 'text-base-content/60 hover:bg-base-300/50'}`}>
								<div className="flex flex-1 min-w-0 items-center gap-2">
									<TbTerminal2 className="size-4 shrink-0" />
									<span className="font-mono truncate">{session.title}</span>
								</div>
								<button className="btn btn-ghost btn-xs btn-square opacity-0 group-hover:opacity-100 shrink-0 focus-visible:opacity-100" aria-label={`Закрити сесію ${session.title}`}>
									<TbX className="size-3" />
								</button>
							</div>
						))}
						<button className="btn btn-ghost btn-xs btn-square shrink-0 ml-1" aria-label="Нова сесія" title="Нова сесія">
							<TbPlus className="size-4" />
						</button>
					</div>

					<div className="flex shrink-0 items-center gap-1 ml-auto mb-2">
						<div className="join">
							<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Зменшити шрифт" title="Зменшити шрифт">
								<TbTextDecrease className="size-4" />
							</button>
							<button className="btn btn-neutral btn-sm btn-square join-item" aria-label="Збільшити шрифт" title="Збільшити шрифт">
								<TbTextIncrease className="size-4" />
							</button>
						</div>

						<button className="btn btn-neutral btn-sm btn-square" aria-label="Копіювати виділене" title="Копіювати виділене">
							<TbCopy className="size-4" />
						</button>
						<button className="btn btn-neutral btn-sm btn-square" aria-label="Очистити екран" title="Очистити екран">
							<TbEraser className="size-4" />
						</button>
						<button className="btn btn-neutral btn-sm btn-square" aria-label="На весь екран" title="На весь екран">
							<TbMaximize className="size-4" />
						</button>
					</div>
				</div>

				<div className="flex-1 min-h-0 overflow-auto p-4 font-mono text-sm leading-relaxed whitespace-pre">
					{lines.map((line, index) => <TerminalLine key={index} line={line} />)}
					<div>
						<Prompt cwd="/var/www" />
						<span className="inline-block w-2 h-4 align-text-bottom bg-base-content animate-pulse" />
					</div>
				</div>

				<footer className="flex items-center gap-4 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">
					<span className="flex items-center gap-2">
						<span aria-hidden="true" className="status status-success" />
						Підключено
					</span>
					<span>bash</span>
					<span className="ml-auto">UTF-8</span>
					<span>120 × 32</span>
				</footer>
			</div>
		</div>
	);
}
