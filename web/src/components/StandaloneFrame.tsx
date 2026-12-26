import type { IconType } from 'react-icons';

interface StandaloneFrameProps {
	icon: IconType;
	title: string;
	// Right side of the header (a step counter).
	aside?: React.ReactNode;
	footer: React.ReactNode;
	isWide?: boolean;
	children: React.ReactNode;
}

function HeaderIcon({ icon: Icon }: { icon: IconType }) {
	return <Icon className="size-4" />;
}

// A page outside the panel layout (sign-in, 404) in the same frame as the panel's own pages:
// outer card → inner rounded-box with a header row, content and a status footer.
export default function StandaloneFrame({ icon, title, aside, footer, isWide = false, children }: StandaloneFrameProps) {
	return (
		<div className="grid place-items-center min-h-dvh bg-base-300 p-4">
			<div className={`bg-base-200 border-base-300 rounded-box border p-4 max-w-full ${isWide ? 'w-xl' : 'w-md'}`}>
				<div className="rounded-box border border-base-content/10 bg-base-300 overflow-hidden">
					<header className="flex items-center gap-3 p-2 bg-base-200/60">
						<span className="grid place-items-center size-8 rounded-field bg-primary/15 text-primary">
							<HeaderIcon icon={icon} />
						</span>
						<div className="min-w-0 leading-tight">
							<div className="text-xs text-base-content/50">swebpanel</div>
							<h1 className="text-sm font-semibold">{title}</h1>
						</div>
						{aside && <div className="ml-auto pr-2 text-xs text-base-content/50">{aside}</div>}
					</header>

					<div className="flex flex-col p-5">{children}</div>

					<footer className="flex items-center gap-2 px-4 h-8 border-t border-base-content/10 text-xs text-base-content/60">{footer}</footer>
				</div>
			</div>
		</div>
	);
}
