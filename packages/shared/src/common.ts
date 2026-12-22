import { z } from 'zod';

// POST /api/<section>/preview: what creating the object will run, step by step,
// built by the same code that runs it, so the page shows exactly what will happen.
export const previewSchema = z.array(z.object({
	title: z.string(),
	code: z.string(),
}));

export type Preview = z.infer<typeof previewSchema>;

// Linux login: what useradd accepts by default on Ubuntu (NAME_REGEX).
export const linuxLoginSchema = z.string()
	.regex(/^[a-z_][a-z0-9_-]{0,31}$/, 'Малі латинські літери, цифри, «-» і «_», до 32 символів, на початку — літера');
