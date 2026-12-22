import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../audit/audit.service.js';
import { NotifierService } from '../notifications/notifier.service.js';
import type { CurrentUser, LoginResponse, TotpSetupResponse } from 'swebpanel-shared';
import { unauthenticated, validationFailed } from '../common/api-exception.js';
import type { Env } from '../config/env.js';
import { SettingsStore } from '../settings/settings.store.js';
import { LinuxAccounts } from '../system/linux-accounts.js';
import { LoginLimiter } from './login-limiter.js';
import { PamAuthenticator } from './pam.js';
import { PanelUsersRepository } from './panel-users.repository.js';
import { SessionsRepository } from './sessions.repository.js';
import type { Session } from './sessions.repository.js';
import { generateRecoveryCodes, generateSecret, hashToken, otpauthUri, verifyCode } from './totp.js';

const pendingTtlMs = 10 * 60_000;
const wrongCode = 'Невірний код. Спробуйте ще раз';

interface PendingTotp {
	secret: string;
	recoveryCodeHashes: string[];
}

export interface Client {
	ip: string;
	userAgent: string;
}

@Injectable()
export class AuthService implements OnModuleInit {
	private readonly logger = new Logger(AuthService.name);

	constructor(
		private readonly pam: PamAuthenticator,
		private readonly accounts: LinuxAccounts,
		private readonly users: PanelUsersRepository,
		private readonly sessions: SessionsRepository,
		private readonly settings: SettingsStore,
		private readonly limiter: LoginLimiter,
		private readonly config: ConfigService<Env, true>,
		private readonly audit: AuditService,
		private readonly notifier: NotifierService,
	) {}

	onModuleInit() {
		const initial = this.config.get('PANEL_INITIAL_ADMIN', { infer: true });
		if (initial !== undefined && this.users.count() === 0) {
			this.users.grant(initial);
			this.logger.log(`Panel access granted to ${initial} (PANEL_INITIAL_ADMIN)`);
		}
		this.sessions.deleteExpired();
	}

	// Step 1: Linux login and password. Always runs PAM, even for logins that may not sign in,
	// so the answer time doesn't tell which accounts exist or are allowed.
	async login(login: string, password: string, client: Client): Promise<{ token: string; response: LoginResponse }> {
		const keys = [`ip:${client.ip}`, `login:${login}`];
		this.limiter.assertAllowed(...keys);

		const result = await this.pam.check(login, password);
		const account = await this.accounts.find(login);
		const panelUser = this.users.find(login);
		const allowed = account !== null && panelUser !== null && await this.accounts.isHuman(account);
		if (result !== 'ok' || !allowed) {
			this.limiter.fail(...keys);
			if (result === 'locked' && allowed) {
				throw unauthenticated('Обліковий запис заблоковано або термін дії пароля минув');
			}
			throw unauthenticated('Невірний логін або пароль');
		}

		const state = panelUser.totpSecret === null ? 'totp-setup' : 'totp';
		const { token } = this.sessions.create(login, state, pendingTtlMs, client.ip, client.userAgent);
		return { token, response: { next: state } };
	}

	// A new secret for the authenticator app: on first sign-in, or to move to another device.
	startTotpSetup(session: Session): TotpSetupResponse {
		const secret = generateSecret();
		const recoveryCodes = generateRecoveryCodes();
		const pending: PendingTotp = { secret, recoveryCodeHashes: recoveryCodes.map(hashToken) };
		this.sessions.update(session.id, { pendingSecret: JSON.stringify(pending) });
		const issuer = `swebpanel ${this.settings.get().serverName}`;
		return { secret, uri: otpauthUri(secret, session.login, issuer), recoveryCodes };
	}

	// Step 2 of sign-in: a code from the app (or a recovery code). Ends with a fresh active session.
	completeLogin(session: Session, code: string, client: Client): string {
		const keys = [`ip:${client.ip}`, `login:${session.login}`];
		this.limiter.assertAllowed(...keys);

		const accepted = session.state === 'totp-setup'
			? this.confirmPendingTotp(session, code)
			: this.checkCode(session.login, code, { allowRecovery: true });
		if (!accepted) {
			this.limiter.fail(...keys);
			throw validationFailed(wrongCode, { code: wrongCode });
		}
		this.limiter.reset(...keys);

		// New token after sign-in, so a token seen before it (session fixation) is worthless.
		this.sessions.delete(session.id);
		const minutes = this.settings.get();
		const { token, session: active } = this.sessions.create(session.login, 'active', minutes.sessionMinutes * 60_000, client.ip, client.userAgent);
		const isNewIp = !this.audit.hasSignedInFrom(session.login, client.ip);
		this.audit.recordSignIn(session.login, client.ip);
		if (isNewIp) {
			void this.notifier.notify({ event: 'new-ip-login', title: `Вхід у панель з нового IP ${client.ip}`, message: `Користувач ${session.login}, браузер: ${client.userAgent || 'невідомий'}` }, `ip:${session.login}:${client.ip}`, 0);
		}
		// The sign-in code counts as a confirmation too: no second code right after signing in.
		if (minutes.elevationMinutes > 0) {
			this.sessions.update(active.id, { elevatedUntil: new Date(Date.now() + minutes.elevationMinutes * 60_000).toISOString() });
		}
		return token;
	}

	// Moving to another device from Settings: the new secret replaces the old one only after a code from it.
	confirmTotpReplace(session: Session, code: string) {
		if (!this.confirmPendingTotp(session, code)) {
			throw validationFailed(wrongCode, { code: wrongCode });
		}
	}

	regenerateRecoveryCodes(session: Session): string[] {
		const codes = generateRecoveryCodes();
		this.users.setRecoveryCodes(session.login, codes.map(hashToken));
		return codes;
	}

	elevate(session: Session, code: string): string {
		const key = `elevate:${session.login}`;
		this.limiter.assertAllowed(key);
		if (!this.checkCode(session.login, code, { allowRecovery: false })) {
			this.limiter.fail(key);
			throw validationFailed(wrongCode, { code: wrongCode });
		}
		this.limiter.reset(key);
		// "Ask every time" still needs the confirmation to live until the retried request arrives.
		const minutes = this.settings.get().elevationMinutes || 1;
		const until = new Date(Date.now() + minutes * 60_000).toISOString();
		this.sessions.update(session.id, { elevatedUntil: until });
		return until;
	}

	dropElevation(session: Session) {
		this.sessions.update(session.id, { elevatedUntil: null });
	}

	logout(session: Session) {
		this.sessions.delete(session.id);
	}

	async me(session: Session): Promise<CurrentUser> {
		const account = await this.accounts.find(session.login);
		const until = session.elevatedUntil !== null && new Date(session.elevatedUntil).getTime() > Date.now() ? session.elevatedUntil : null;
		return {
			login: session.login,
			name: account?.name || session.login,
			elevatedUntil: until,
			elevationMinutes: this.settings.get().elevationMinutes,
			serverName: this.settings.get().serverName,
		};
	}

	private confirmPendingTotp(session: Session, code: string): boolean {
		if (session.pendingSecret === null || !/^\d{6}$/.test(code)) {
			return false;
		}
		const pending = JSON.parse(session.pendingSecret) as PendingTotp;
		const step = verifyCode(pending.secret, code, 0);
		if (step === null) {
			return false;
		}
		this.users.setTotp(session.login, pending.secret, pending.recoveryCodeHashes, step);
		this.sessions.update(session.id, { pendingSecret: null });
		return true;
	}

	private checkCode(login: string, code: string, { allowRecovery }: { allowRecovery: boolean }): boolean {
		const user = this.users.find(login);
		if (user?.totpSecret == null) {
			return false;
		}
		if (/^\d{6}$/.test(code)) {
			const step = verifyCode(user.totpSecret, code, user.totpLastStep);
			return step !== null && this.users.useStep(login, user.totpLastStep, step);
		}
		if (!allowRecovery) {
			return false;
		}
		const hash = hashToken(code.toLowerCase());
		if (!user.recoveryCodes.includes(hash)) {
			return false;
		}
		this.users.setRecoveryCodes(login, user.recoveryCodes.filter((item) => item !== hash));
		return true;
	}

	recoveryCodesLeft(login: string): number {
		return this.users.find(login)?.recoveryCodes.length ?? 0;
	}

	totpConfiguredAt(login: string): string | null {
		return this.users.find(login)?.totpConfiguredAt ?? null;
	}
}
