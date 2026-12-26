import type { HttpNetworkFrame } from 'msw/experimental';
import { authHandlers } from './auth';
import { servicesHandlers } from './services';
import { firewallHandlers } from './firewall';
import { logsHandlers } from './logs';
import { settingsHandlers } from './settings';
import { dashboardHandlers } from './dashboard';
import { backupsHandlers } from './backups';
import { databasesHandlers } from './databases';
import { jobsHandlers } from './jobs';
import { projectsHandlers } from './projects';
import { sshHandlers } from './ssh';
import { usersHandlers } from './users';
import { filesHandlers } from './files';
import { terminalHandlers } from './terminal';

export const handlers = [...authHandlers, ...servicesHandlers, ...usersHandlers, ...sshHandlers, ...firewallHandlers, ...logsHandlers, ...settingsHandlers, ...dashboardHandlers, ...jobsHandlers, ...projectsHandlers, ...databasesHandlers, ...backupsHandlers, ...filesHandlers, ...terminalHandlers];

interface UnhandledFrame {
	frame: { protocol: string; data: unknown };
	defaults: { warn: () => void };
}

// Warns only about API requests without a handler. Pages, scripts and styles go to Vite as usual:
// a reload of /services is a request too, and it is not an API call.
export function onUnhandledFrame({ frame, defaults }: UnhandledFrame) {
	if (frame.protocol !== 'http') {
		return;
	}
	const { pathname } = new URL((frame as HttpNetworkFrame).data.request.url);
	if (pathname.startsWith('/api/')) {
		defaults.warn();
	}
}
