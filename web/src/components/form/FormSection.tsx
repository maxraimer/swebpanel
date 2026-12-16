export default function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
	return (
		<section className="rounded-box border border-base-content/10 bg-base-200/40">
			<header className="px-5 py-3 border-b border-base-content/10">
				<h2 className="text-sm font-semibold">{title}</h2>
				{description && <p className="mt-0.5 text-xs text-base-content/50">{description}</p>}
			</header>
			<div className="px-5">{children}</div>
		</section>
	);
}
