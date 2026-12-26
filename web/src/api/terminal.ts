import { useQuery } from '@tanstack/react-query';
import { terminalTicketSchema, terminalUsersSchema } from 'swebpanel-shared';
import { apiGet, apiPost } from './client';
import { queryKeys } from './keys';

export function useTerminalUsers() {
	return useQuery({ queryKey: queryKeys.terminalUsers, queryFn: () => apiGet('/terminal/users', terminalUsersSchema), staleTime: 60_000 });
}

// A one-minute pass for a shell as another account; the API client asks for 2FA first.
export async function requestTerminalTicket(as: string): Promise<string> {
	const { ticket } = await apiPost('/terminal/ticket', { as }, terminalTicketSchema);
	return ticket;
}
