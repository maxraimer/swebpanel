import { Injectable, Logger } from '@nestjs/common';
import type { NotificationEvent, Settings } from 'swebpanel-shared';
import { SettingsStore } from '../settings/settings.store.js';
import { CommandRunner } from '../system/command-runner.js';

export interface Notice {
	event: NotificationEvent;
	title: string;
	message: string;
}

// Sends notices about server events by email (through the local MTA's sendmail) and Telegram,
// as the settings say. A failure is logged, never thrown: a notice must not break what caused it.
@Injectable()
export class NotifierService {
	private readonly logger = new Logger(NotifierService.name);
	private readonly lastSent = new Map<string, number>();

	constructor(private readonly settings: SettingsStore, private readonly runner: CommandRunner) {}

	// `key` folds repeats (the same failed service) into one notice per `quietMs`.
	async notify(notice: Notice, key = `${notice.event}:${notice.title}`, quietMs = 6 * 3600_000) {
		const settings = this.settings.get();
		if (!settings.notifyEvents.includes(notice.event)) {
			return;
		}
		const last = this.lastSent.get(key) ?? 0;
		if (Date.now() - last < quietMs) {
			return;
		}
		this.lastSent.set(key, Date.now());
		await this.send(settings, notice).catch((error: unknown) => this.logger.warn(`Сповіщення не надіслано: ${String(error)}`));
	}

	// For the "send a test" button: errors go back to the user.
	async sendTest(settings: Settings) {
		const notice: Notice = { event: 'service-failed', title: 'Тестове сповіщення', message: `Сповіщення з панелі сервера ${settings.serverName} працюють.` };
		const channels = await this.send(settings, notice);
		return channels;
	}

	private async send(settings: Settings, notice: Notice): Promise<string[]> {
		const channels: string[] = [];
		const text = `[${settings.serverName}] ${notice.title}\n${notice.message}`;
		if (settings.telegramEnabled && settings.telegramBotToken !== '' && settings.telegramChatId !== '') {
			await this.sendTelegram(settings.telegramBotToken, settings.telegramChatId, text);
			channels.push('Telegram');
		}
		if (settings.notifyEmail !== '') {
			await this.sendEmail(settings.notifyEmail, `[${settings.serverName}] ${notice.title}`, notice.message);
			channels.push('email');
		}
		return channels;
	}

	private async sendTelegram(token: string, chatId: string, text: string) {
		if (!/^\d+:[\w-]+$/.test(token)) {
			throw new Error('Невірний формат токена бота');
		}
		const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ chat_id: chatId, text }),
			signal: AbortSignal.timeout(10_000),
		});
		if (!response.ok) {
			const body = await response.json().catch(() => ({})) as { description?: string };
			throw new Error(`Telegram відповів ${response.status}: ${body.description ?? 'невідома помилка'}`);
		}
	}

	private async sendEmail(to: string, subject: string, body: string) {
		if (!this.runner.isInstalled('sendmail')) {
			throw new Error('На сервері немає поштового агента (sendmail): встановіть, наприклад, postfix або msmtp-mta');
		}
		const encodedSubject = `=?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`;
		const message = [`To: ${to}`, `Subject: ${encodedSubject}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', '', body, ''].join('\n');
		// -t would read recipients from the headers; the address is passed as an argument instead, after "--".
		await this.runner.run('sendmail', ['-i', '--', to], { input: message, timeoutMs: 20_000 });
	}
}
