import { delay, http, HttpResponse } from 'msw';
import { terminalTicketRequestSchema } from 'swebpanel-shared';
import type { TerminalUsers } from 'swebpanel-shared';
import { apiError } from '../apiError';
import { readJson } from '../readJson';
import { requireElevation, requireSession } from './auth';

const users: TerminalUsers = {
	self: 'maxim',
	canSwitch: true,
	users: [
		{ login: 'root', name: 'root', isAdmin: true },
		{ login: 'deploy', name: 'Deploy', isAdmin: false },
	],
};

// The shell itself needs the real server (a WebSocket); these only fill the "as another user" menu.
export const terminalHandlers = [
	http.get('/api/terminal/users', async () => {
		await delay(200);
		return requireSession() ?? HttpResponse.json(users);
	}),
	http.post('/api/terminal/ticket', async ({ request }) => {
		const body = terminalTicketRequestSchema.safeParse(await readJson(request));
		if (!body.success) {
			return apiError(422, 'VALIDATION_FAILED', 'Перевірте введені дані');
		}
		return requireElevation(`Відкрити термінал від імені ${body.data.as}`) ?? HttpResponse.json({ ticket: 'mock-ticket' });
	}),
];
