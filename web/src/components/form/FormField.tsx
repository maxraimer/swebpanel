interface FormFieldProps {
	label: string;
	hint?: string;
	// Message under the field: from the Zod schema in the browser, or from the server's 422.
	error?: string;
	children: React.ReactNode;
}

export default function FormField({ label, hint, error, children }: FormFieldProps) {
	return (
		<div className="grid grid-cols-1 md:grid-cols-[13rem_1fr] gap-2 md:gap-6 py-3 border-b border-base-content/10 last:border-b-0">
			<div>
				<div className="text-sm">{label}</div>
				{hint && <div className="mt-0.5 text-xs text-base-content/50">{hint}</div>}
			</div>
			<div className="flex flex-col justify-center gap-2 min-w-0">
				{children}
				{error && <span className="text-xs text-error" role="alert">{error}</span>}
			</div>
		</div>
	);
}
