// Every query key in one place, so actions invalidate exactly what they change.
export const queryKeys = {
	me: ['me'],
	services: ['services'],
	settings: ['settings'],
	users: ['users'],
	sshKeys: ['ssh-keys'],
	sshConfig: ['ssh-config'],
	firewall: ['firewall'],
	ports: ['ports'],
	banned: ['banned'],
	projects: ['projects'],
	logs: ['logs'],
	logSources: ['log-sources'],
	dashboard: ['dashboard'],
	updates: ['updates'],
};
