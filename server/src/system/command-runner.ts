import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { Injectable } from '@nestjs/common';

// The only programs the panel may start. Arguments always go as an array, never through a shell:
// this panel controls the host, so user input must never be able to become a command.
const programs = [
	'systemctl',
	'journalctl',
	'getent',
	'id',
	'useradd',
	'userdel',
	'usermod',
	'chpasswd',
	'gpasswd',
	'passwd',
	'ufw',
	'fail2ban-client',
	'nginx',
	'certbot',
	'mysql',
	'mysqldump',
	'mongodump',
	'psql',
	'pg_dump',
	'pg_dumpall',
	'pg_lsclusters',
	'tar',
	'sshd',
	'ssh-keygen',
	'python3',
	'runuser',
	'git',
	'apt-get',
	'timedatectl',
	'sendmail',
	'docker',
	'pg_restore',
	'steamcmd',
	'java',
	'node',
	'php',
] as const;

export type Program = typeof programs[number];

const searchPath = ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin', '/usr/games'];

function locate(program: Program): string | null {
	// Types already limit callers; this also stops a name built at run time.
	if (!(programs as readonly string[]).includes(program)) {
		return null;
	}
	for (const dir of searchPath) {
		const path = `${dir}/${program}`;
		if (existsSync(path)) {
			return path;
		}
	}
	return null;
}

export class CommandError extends Error {
	constructor(
		readonly program: Program,
		message: string,
		readonly exitCode: number | null,
		readonly stderr: string,
	) {
		super(message);
		this.name = 'CommandError';
	}
}

export interface RunOptions {
	// Written to the program's stdin (passwords, SQL): never put secrets into arguments.
	input?: string;
	timeoutMs?: number;
	// Exit codes that are not errors (e.g. systemctl is-active answers 3 for "inactive").
	okExitCodes?: number[];
	env?: Record<string, string>;
	cwd?: string;
	maxBuffer?: number;
}

export interface RunResult {
	stdout: string;
	stderr: string;
	exitCode: number;
}

@Injectable()
export class CommandRunner {
	private readonly paths = new Map<Program, string | null>();

	// Absolute path of an allowed program, or null when it is not installed.
	which(program: Program): string | null {
		if (!this.paths.has(program)) {
			this.paths.set(program, locate(program));
		}
		return this.paths.get(program) ?? null;
	}

	isInstalled(program: Program): boolean {
		return this.which(program) !== null;
	}

	run(program: Program, args: readonly string[], options: RunOptions = {}): Promise<RunResult> {
		const path = this.which(program);
		if (path === null) {
			return Promise.reject(new CommandError(program, `Програму ${program} не встановлено`, null, ''));
		}
		return new Promise((resolve, reject) => {
			const child = execFile(path, args, {
				encoding: 'utf8',
				timeout: options.timeoutMs ?? 30_000,
				maxBuffer: options.maxBuffer ?? 32 * 1024 * 1024,
				cwd: options.cwd,
				// C locale: machine-readable output never depends on the server's language.
				env: { PATH: searchPath.join(':'), LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', ...options.env },
			}, (error, stdout, stderr) => {
				const exitCode = error === null ? 0 : typeof error.code === 'number' ? error.code : null;
				if (exitCode !== null && (exitCode === 0 || options.okExitCodes?.includes(exitCode))) {
					resolve({ stdout, stderr, exitCode });
					return;
				}
				const text = stderr.trim() || stdout.trim() || (error?.killed ? 'перевищено час очікування' : error?.message) || 'невідома помилка';
				reject(new CommandError(program, `${program}: ${text.split('\n').slice(-3).join(' ')}`, exitCode, stderr));
			});
			if (options.input !== undefined) {
				child.stdin?.end(options.input);
			}
		});
	}

	// A long-running process whose output is read as it comes (journalctl -f, tar of big trees).
	spawn(program: Program, args: readonly string[], options: { cwd?: string } = {}) {
		const path = this.which(program);
		if (path === null) {
			throw new CommandError(program, `Програму ${program} не встановлено`, null, '');
		}
		return spawn(path, args, {
			cwd: options.cwd,
			env: { PATH: searchPath.join(':'), LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
			stdio: ['ignore', 'pipe', 'pipe'],
		});
	}

	// Like spawn, but the caller writes to its stdin (a dump fed to psql or mysql).
	spawnWithInput(program: Program, args: readonly string[]) {
		const path = this.which(program);
		if (path === null) {
			throw new CommandError(program, `Програму ${program} не встановлено`, null, '');
		}
		return spawn(path, args, {
			env: { PATH: searchPath.join(':'), LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
			stdio: ['pipe', 'pipe', 'pipe'],
		});
	}

	// An interactive process: stdin, stdout and an extra pipe on fd 3 for control messages.
	spawnInteractive(program: Program, args: readonly string[]) {
		const path = this.which(program);
		if (path === null) {
			throw new CommandError(program, `Програму ${program} не встановлено`, null, '');
		}
		return spawn(path, args, {
			env: { PATH: searchPath.join(':'), LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
			stdio: ['pipe', 'pipe', 'pipe', 'pipe'],
		});
	}
}
