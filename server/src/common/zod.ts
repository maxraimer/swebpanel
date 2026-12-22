import type { PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { validationFailed } from './api-exception.js';

// Field path → first message, for errors under form fields: { "ports.0": "Невірний порт" }.
export function issuesToDetails(issues: readonly z.core.$ZodIssue[]): Record<string, string> {
	const details: Record<string, string> = {};
	for (const issue of issues) {
		const key = issue.path.map(String).join('.') || '_';
		details[key] ??= issue.message;
	}
	return details;
}

// Parses a request part with a shared schema; invalid input is a 422 with field details.
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.output<T> {
	const result = schema.safeParse(value);
	if (!result.success) {
		throw validationFailed('Перевірте введені дані', issuesToDetails(result.error.issues));
	}
	return result.data;
}

// @Body(new ZodPipe(schema)) / @Query(new ZodPipe(schema)): same as parseInput, as a Nest pipe.
export class ZodPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
	constructor(private readonly schema: T) {}

	transform(value: unknown): z.output<T> {
		return parseInput(this.schema, value);
	}
}
