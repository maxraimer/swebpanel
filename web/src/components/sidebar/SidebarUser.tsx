import { TbLogout, TbUserCircle } from 'react-icons/tb';
import { useCurrentUser, useLogout } from '../../api/auth';

// Who is signed in, and the sign-out button.
export default function SidebarUser({ isCollapsed }: { isCollapsed: boolean }) {
	const { data: user } = useCurrentUser();
	const logout = useLogout();
	const button = (
		<button className="btn btn-ghost btn-sm btn-square" aria-label="Вийти" title="Вийти" disabled={logout.isPending} onClick={() => logout.mutate()}>
			{logout.isPending ? <span className="loading loading-spinner loading-xs" /> : <TbLogout className="size-4" />}
		</button>
	);

	if (isCollapsed) {
		return button;
	}

	return (
		<div className="flex flex-1 min-w-0 items-center gap-2 px-2 h-8 text-xs">
			<TbUserCircle className="size-4 shrink-0 text-base-content/60" />
			<span className="flex-1 min-w-0 truncate" title={user?.name}>{user?.login}</span>
			{button}
		</div>
	);
}
