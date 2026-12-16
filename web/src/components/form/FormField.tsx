export default function FormField({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
	return (
		<div className="grid grid-cols-1 md:grid-cols-[13rem_1fr] gap-2 md:gap-6 py-3 border-b border-base-content/10 last:border-b-0">
			<div>
				<div className="text-sm">{label}</div>
				{hint && <div className="mt-0.5 text-xs text-base-content/50">{hint}</div>}
			</div>
			<div className="flex flex-col justify-center gap-2 min-w-0">{children}</div>
		</div>
	);
}
