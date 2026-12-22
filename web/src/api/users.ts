import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { serverUserSchema } from 'swebpanel-shared';
import type { CreateUserRequest, ServerUser, UpdateUserRequest } from 'swebpanel-shared';
import { apiDelete, apiGet, apiPatch, apiPost } from './client';
import { queryKeys } from './keys';

export function getUsers() {
	return apiGet('/users', serverUserSchema.array());
}

export function useUsers() {
	return useQuery({ queryKey: queryKeys.users, queryFn: getUsers });
}

export function useCreateUser() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (body: CreateUserRequest) => apiPost('/users', body),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.users }),
		// The form shows its own errors under the fields.
		meta: { silent: true },
	});
}

// Switches move at once and go back if the server refuses (optimistic update).
export function useUpdateUser() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ login, ...body }: UpdateUserRequest & { login: string }) => apiPatch(`/users/${encodeURIComponent(login)}`, body),
		onMutate: async ({ login, ...body }) => {
			await queryClient.cancelQueries({ queryKey: queryKeys.users });
			const previous = queryClient.getQueryData<ServerUser[]>(queryKeys.users);
			queryClient.setQueryData<ServerUser[]>(queryKeys.users, (users) => users?.map((user) => (user.login === login ? { ...user, ...body } : user)));
			return { previous };
		},
		onError: (_error, _variables, context) => queryClient.setQueryData(queryKeys.users, context?.previous),
		onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.users }),
	});
}

export function useDeleteUser() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ login, removeHome }: { login: string; removeHome: boolean }) => apiDelete(`/users/${encodeURIComponent(login)}?removeHome=${removeHome}`),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.users }),
	});
}
