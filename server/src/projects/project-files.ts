import type { CreateProjectRequest, ProjectCategory, ProjectKind } from 'swebpanel-shared';
import { managedMarker } from '../nginx/nginx-config.js';

export const categoryOf: Record<ProjectKind, ProjectCategory> = {
	node: 'web',
	php: 'web',
	static: 'web',
	custom: 'web',
	docker: 'docker',
	minecraft: 'game',
	cs2: 'game',
};

export function directoryOf(kind: ProjectKind, name: string): string {
	return categoryOf[kind] === 'web' ? `/var/www/${name}` : `/srv/${name}`;
}

export function unitName(name: string): string {
	return `swebpanel-${name}.service`;
}

// Kinds served by nginx from files (no process of their own).
export function hasUnit(kind: ProjectKind): boolean {
	return kind !== 'static' && kind !== 'php';
}

export function needsPort(kind: ProjectKind): boolean {
	return hasUnit(kind);
}

export function workingDirectory(kind: ProjectKind, directory: string): string {
	return kind === 'minecraft' || kind === 'cs2' ? `${directory}/server` : `${directory}/app`;
}

export function execStart(request: Pick<CreateProjectRequest, 'kind' | 'startCommand' | 'port' | 'memoryMb' | 'game'>, directory: string): { start: string; stop?: string } {
	switch (request.kind) {
		case 'docker':
			return { start: '/usr/bin/docker compose up --remove-orphans', stop: '/usr/bin/docker compose down' };
		case 'minecraft': {
			const memory = request.memoryMb || 2048;
			return { start: `/usr/bin/java -Xms512M -Xmx${Math.max(1024, memory - 256)}M -jar paper.jar --nogui` };
		}
		case 'cs2': {
			const token = request.game.token ? ` +sv_setsteamaccount ${request.game.token}` : '';
			return { start: `${directory}/server/game/bin/linuxsteamrt64/cs2 -dedicated -port ${request.port} -maxplayers ${request.game.maxPlayers} +map ${request.game.map || 'de_dust2'}${token}` };
		}
		default:
			return { start: request.startCommand };
	}
}

export function renderUnit(options: { name: string; kind: ProjectKind; directory: string; port: number; start: string; stop?: string; memoryMb: number; cpuPercent: number }): string {
	const lines = [
		managedMarker,
		'[Unit]',
		`Description=swebpanel project ${options.name}`,
		'After=network-online.target',
		'Wants=network-online.target',
		'',
		'[Service]',
		'Type=simple',
		`User=${options.name}`,
		`Group=${options.name}`,
	];
	if (options.kind === 'docker') {
		lines.push('SupplementaryGroups=docker');
	}
	lines.push(
		`WorkingDirectory=${workingDirectory(options.kind, options.directory)}`,
		`Environment=PORT=${options.port}`,
		`Environment=HOME=${options.directory}`,
		// Settings the panel adds later (DATABASE_URL from «Бази даних»); the - allows the file to be missing.
		`EnvironmentFile=-${options.directory}/.env`,
	);
	if (options.kind === 'node') {
		lines.push('Environment=NODE_ENV=production');
	}
	lines.push(`ExecStart=${options.start}`);
	if (options.stop) {
		lines.push(`ExecStop=${options.stop}`);
	}
	lines.push('Restart=on-failure', 'RestartSec=5');
	if (options.memoryMb > 0) {
		lines.push(`MemoryMax=${options.memoryMb}M`);
	}
	if (options.cpuPercent > 0) {
		lines.push(`CPUQuota=${options.cpuPercent}%`);
	}
	lines.push('NoNewPrivileges=true', 'PrivateTmp=true', 'ProtectSystem=full', '', '[Install]', 'WantedBy=multi-user.target', '');
	return lines.join('\n');
}

export function renderPhpPool(name: string, version: string): string {
	return [
		managedMarker,
		`[${name}]`,
		`user = ${name}`,
		`group = ${name}`,
		`listen = /run/php/${name}.sock`,
		'listen.owner = www-data',
		'listen.group = www-data',
		'pm = ondemand',
		'pm.max_children = 10',
		'pm.process_idle_timeout = 30s',
		`php_admin_value[open_basedir] = /var/www/${name}:/tmp`,
		`; php ${version}`,
		'',
	].join('\n');
}

export function minecraftProperties(request: Pick<CreateProjectRequest, 'port' | 'game'>): string {
	return [
		`server-port=${request.port}`,
		`max-players=${request.game.maxPlayers}`,
		`motd=${request.game.serverName || 'Minecraft server'}`,
		`level-name=${request.game.map || 'world'}`,
		'online-mode=true',
		'',
	].join('\n');
}

export const placeholderPage = `<!doctype html>
<html lang="uk">
<meta charset="utf-8">
<title>Сайт працює</title>
<p>Сайт створено в swebpanel. Завантажте файли в теку public.</p>
</html>
`;
