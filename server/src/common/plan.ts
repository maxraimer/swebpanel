import type { Preview } from 'swebpanel-shared';

// A change to the server as a list of steps. The same list is shown on the form
// (POST …/preview) and executed on submit, so the preview is exactly what runs.
export interface PlanStep {
	title: string;
	// What the step does, as the user would type it (commands, file contents). Display only:
	// execution never goes through a shell.
	code: string;
	run: () => Promise<unknown>;
}

export function toPreview(steps: PlanStep[]): Preview {
	return steps.map(({ title, code }) => ({ title, code }));
}

export async function runPlan(steps: PlanStep[]) {
	for (const step of steps) {
		await step.run();
	}
}

// One argument as a shell would need it, for display.
export function quote(value: string): string {
	return /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replaceAll('\'', '\'\\\'\'')}'`;
}

export function commandLine(program: string, args: readonly string[]): string {
	return [program, ...args.map(quote)].join(' ');
}
