import { open } from 'node:fs/promises';

// /var/log/lastlog: one 292-byte record per UID (int32 time, char line[32], char host[256]).
const recordSize = 292;

// When each UID last signed in (SSH or console); UIDs that never did are missing.
export async function readLastLogins(uids: number[]): Promise<Map<number, string>> {
	const result = new Map<number, string>();
	const file = await open('/var/log/lastlog', 'r').catch(() => null);
	if (file === null) {
		return result;
	}
	try {
		const buffer = Buffer.alloc(4);
		for (const uid of uids) {
			const { bytesRead } = await file.read(buffer, 0, 4, uid * recordSize);
			const seconds = bytesRead === 4 ? buffer.readInt32LE(0) : 0;
			if (seconds > 0) {
				result.set(uid, new Date(seconds * 1000).toISOString());
			}
		}
	} finally {
		await file.close();
	}
	return result;
}
