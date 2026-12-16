// Loading placeholder for card grids (projects, dashboard widgets).
export default function SkeletonCards({ count = 6 }: { count?: number }) {
	return (
		<>
			{Array.from({ length: count }, (_, index) => (
				<div key={index} aria-hidden="true" className="flex flex-col gap-4 p-4 rounded-box border border-base-content/10 bg-base-300">
					<div className="flex items-center gap-3">
						<div className="skeleton size-10 shrink-0 rounded-field" />
						<div className="flex flex-col gap-2 flex-1">
							<div className="skeleton h-4 w-32" />
							<div className="skeleton h-3 w-20" />
						</div>
					</div>
					<div className="skeleton h-9 w-full" />
					<div className="grid grid-cols-2 gap-3">
						<div className="skeleton h-3 w-24" />
						<div className="skeleton h-3 w-16" />
						<div className="skeleton h-3 w-28" />
						<div className="skeleton h-3 w-20" />
					</div>
				</div>
			))}
		</>
	);
}
