import { z } from 'zod';

// An absolute path; the server normalizes it (no "..", no NUL).
export const filePathSchema = z.string().startsWith('/', 'Шлях має починатися з /').max(4096).refine((value) => !value.includes('\0'), 'Недопустимий символ у шляху');

export const fileNameSchema = z.string().trim().min(1, 'Вкажіть ім\'я').max(255, 'Задовге ім\'я')
	.refine((value) => !value.includes('/') && !value.includes('\0'), 'Ім\'я не може містити /')
	.refine((value) => value !== '.' && value !== '..', 'Недопустиме ім\'я');

export const fileEntrySchema = z.object({
	name: z.string(),
	type: z.enum(['folder', 'file', 'link', 'other']),
	// For a link: what it points to is a folder (opens like one).
	isFolderLink: z.boolean(),
	target: z.string().nullable(),
	size: z.number(),
	modified: z.iso.datetime(),
	// Like ls: drwxr-xr-x.
	mode: z.string(),
	owner: z.string(),
	group: z.string(),
});

export const folderListingSchema = z.object({
	path: z.string(),
	parent: z.string().nullable(),
	entries: z.array(fileEntrySchema),
	// More entries than the panel shows at once.
	isTruncated: z.boolean(),
	disk: z.object({ used: z.number(), total: z.number() }).nullable(),
});

export const fileContentSchema = z.object({
	path: z.string(),
	content: z.string(),
	size: z.number(),
	modified: z.iso.datetime(),
	mode: z.string(),
	owner: z.string(),
	isBinary: z.boolean(),
	isTooLarge: z.boolean(),
});

export const saveFileRequestSchema = z.object({
	path: filePathSchema,
	content: z.string().max(5 * 1024 * 1024, 'Файл завеликий для редактора'),
	// The version the editor opened: saving over a newer one is refused.
	expectedModified: z.iso.datetime().nullable(),
});

export const createFolderRequestSchema = z.object({ parent: filePathSchema, name: fileNameSchema });
export const createFileRequestSchema = createFolderRequestSchema;
export const renameRequestSchema = z.object({ path: filePathSchema, name: fileNameSchema });
export const pathsRequestSchema = z.object({ paths: z.array(filePathSchema).min(1).max(1000) });
export const copyRequestSchema = z.object({ paths: z.array(filePathSchema).min(1).max(1000), destination: filePathSchema, isMove: z.boolean() });

export type FileEntry = z.infer<typeof fileEntrySchema>;
export type FolderListing = z.infer<typeof folderListingSchema>;
export type FileContent = z.infer<typeof fileContentSchema>;
export type SaveFileRequest = z.infer<typeof saveFileRequestSchema>;
export type CreateFolderRequest = z.infer<typeof createFolderRequestSchema>;
export type RenameRequest = z.infer<typeof renameRequestSchema>;
export type PathsRequest = z.infer<typeof pathsRequestSchema>;
export type CopyRequest = z.infer<typeof copyRequestSchema>;
