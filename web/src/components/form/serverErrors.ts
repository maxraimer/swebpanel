import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '../../api/ApiError';

// Puts the server's 422 details ({ field: message }) under the form's fields.
// Returns the text for the form footer when the error belongs to no field, null otherwise.
export function applyServerErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>): string | null {
	if (error instanceof ApiError && error.code === 'VALIDATION_FAILED' && error.details) {
		const entries = Object.entries(error.details);
		for (const [field, message] of entries) {
			setError(field as Path<T>, { type: 'server', message });
		}
		return entries.length > 0 ? null : error.message;
	}
	if (error instanceof ApiError && error.code === 'ELEVATION_REQUIRED') {
		// The TOTP dialog was closed: nothing happened, nothing to report.
		return null;
	}
	return error instanceof Error ? error.message : 'Не вдалося виконати дію';
}
