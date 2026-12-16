// Right-column card on the ".../new" pages: what will be created, or the generated command/config.
export default function PreviewCard({ title, code, children }: { title: string; code?: string; children?: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-2">
			<h2 className="text-xs font-semibold uppercase tracking-wide text-base-content/50">{title}</h2>
			{code !== undefined && <pre className="p-3 rounded-box bg-base-200 font-mono text-xs leading-relaxed text-base-content/80 overflow-x-auto whitespace-pre">{code}</pre>}
			{children}
		</section>
	);
}
