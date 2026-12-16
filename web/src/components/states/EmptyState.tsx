import type { IconType } from 'react-icons';

interface EmptyStateProps {
	icon: IconType;
	title: string;
	description?: string;
	// Usually a <Link> to the ".../new" page.
	action?: React.ReactNode;
}

// Shown instead of a list when there is nothing in it yet (or nothing matches the filter).
export default function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
	return (
		<div className="flex flex-col items-center justify-center gap-3 h-full min-h-64 p-8 text-center">
			<div className="grid place-items-center size-14 rounded-full bg-base-content/5 text-base-content/40">
				<Icon className="size-7" />
			</div>
			<div>
				<h2 className="font-semibold">{title}</h2>
				{description && <p className="mt-1 max-w-sm text-sm text-base-content/50">{description}</p>}
			</div>
			{action}
		</div>
	);
}
