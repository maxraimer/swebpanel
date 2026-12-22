import { Injectable } from '@nestjs/common';
import type { CreateUserRequest, ServerUser, UpdateUserRequest, UserKind } from 'swebpanel-shared';
import { conflict, forbidden, notFound } from '../common/api-exception.js';
import { commandLine, runPlan, toPreview } from '../common/plan.js';
import type { PlanStep } from '../common/plan.js';
import { PanelUsersRepository } from '../auth/panel-users.repository.js';
import { SessionsRepository } from '../auth/sessions.repository.js';
import { readAuthorizedKeys, writeAuthorizedKeys } from '../system/authorized-keys.js';
import { CommandRunner } from '../system/command-runner.js';
import { readLastLogins } from '../system/last-login.js';
import { LinuxAccounts } from '../system/linux-accounts.js';
import type { LinuxAccount } from '../system/linux-accounts.js';
import { Systemd } from '../system/systemd.js';

const adminGroups = new Set(['sudo', 'admin', 'wheel']);
const noLogin = /(nologin|false)$/;

@Injectable()
export class UsersService {
	constructor(
		private readonly accounts: LinuxAccounts,
		private readonly runner: CommandRunner,
		private readonly systemd: Systemd,
		private readonly panelUsers: PanelUsersRepository,
		private readonly sessions: SessionsRepository,
	) {}

	async list(): Promise<ServerUser[]> {
		const accounts = await this.accounts.list();
		const [groups, uidMin, lastLogins, passwordStates, services] = await Promise.all([
			this.accounts.groupMap(accounts),
			this.accounts.firstHumanUid(),
			readLastLogins(accounts.map((account) => account.uid)),
			this.accounts.passwordStates(),
			this.servicesByUser(),
		]);
		const allowed = new Set(this.panelUsers.logins());

		return Promise.all(accounts.map(async (account): Promise<ServerUser> => {
			const accountGroups = groups.get(account.login) ?? [];
			const kind = this.kindOf(account, accountGroups, uidMin);
			const isLocked = passwordStates?.get(account.login) === 'locked' && kind !== 'system';
			return {
				login: account.login,
				uid: account.uid,
				kind,
				name: account.name,
				groups: accountGroups,
				home: account.home,
				shell: account.shell,
				sshKeys: kind === 'system' ? 0 : (await readAuthorizedKeys(account)).length,
				lastLogin: lastLogins.get(account.uid),
				isLocked,
				panelAccess: allowed.has(account.login),
				panelBlockReason: this.blockReason(account, kind, isLocked),
				service: services.get(account.login),
			};
		}));
	}

	plan(input: CreateUserRequest): PlanStep[] {
		const isPerson = input.kind === 'person';
		const home = isPerson ? `/home/${input.login}` : `/srv/${input.login}`;
		const args = ['--create-home', '--home-dir', home, '--shell', isPerson ? '/bin/bash' : '/usr/sbin/nologin'];
		if (isPerson && input.groups.length > 0) {
			args.push('--groups', input.groups.join(','));
		}
		args.push(input.login);

		const steps: PlanStep[] = [{
			title: 'Обліковий запис',
			code: commandLine('useradd', args),
			run: async () => {
				if (await this.accounts.find(input.login) !== null) {
					throw conflict(`Користувач ${input.login} вже існує`);
				}
				await this.runner.run('useradd', args);
			},
		}];
		if (isPerson && input.sshKey !== '') {
			steps.push({
				title: 'SSH-ключ',
				code: `# ${home}/.ssh/authorized_keys (0600)\n${input.sshKey}`,
				run: async () => writeAuthorizedKeys(await this.require(input.login), [input.sshKey]),
			});
		}
		if (isPerson && input.panelAccess) {
			steps.push({
				title: 'Панель',
				code: `# дозволити вхід у панель\n# 2FA налаштовується при першому вході`,
				run: () => Promise.resolve(this.panelUsers.grant(input.login)),
			});
		}
		return steps;
	}

	preview(input: CreateUserRequest) {
		return toPreview(this.plan(input));
	}

	async create(input: CreateUserRequest) {
		await runPlan(this.plan(input));
	}

	async update(login: string, input: UpdateUserRequest, actor: string) {
		const account = await this.require(login);
		const kind = this.kindOf(account, await this.accounts.groupsOf(login), await this.accounts.firstHumanUid());
		if (input.isLocked !== undefined) {
			if (account.uid === 0 || kind === 'system') {
				throw forbidden('Системні облікові записи не блокуються з панелі');
			}
			if (login === actor && input.isLocked) {
				throw conflict('Не можна заблокувати власний обліковий запис');
			}
			await this.runner.run('usermod', [input.isLocked ? '--lock' : '--unlock', login]);
			if (input.isLocked) {
				this.sessions.deleteForLogin(login);
			}
		}
		if (input.panelAccess === true) {
			const states = await this.accounts.passwordStates();
			const reason = this.blockReason(account, kind, states?.get(login) === 'locked');
			if (reason !== null) {
				throw forbidden(reason);
			}
			this.panelUsers.grant(login);
		}
		if (input.panelAccess === false && this.panelUsers.revoke(login) === 'last') {
			throw conflict('Це єдиний користувач з доступом до панелі: без нього в панель ніхто не зможе увійти');
		}
	}

	async remove(login: string, removeHome: boolean, actor: string) {
		const account = await this.require(login);
		if (account.uid === 0 || account.uid < await this.accounts.firstHumanUid()) {
			throw forbidden('Системні облікові записи не видаляються з панелі');
		}
		if (login === actor) {
			throw conflict('Не можна видалити власний обліковий запис');
		}
		if (this.panelUsers.find(login) !== null && this.panelUsers.revoke(login) === 'last') {
			throw conflict('Це єдиний користувач з доступом до панелі');
		}
		const services = await this.servicesByUser();
		const service = services.get(login);
		if (service?.isRunning) {
			throw conflict(`Від імені ${login} працює сервіс ${service.name}: спершу зупиніть або видаліть його`);
		}
		await this.runner.run('userdel', removeHome ? ['--remove', login] : [login]);
	}

	async require(login: string): Promise<LinuxAccount> {
		const account = await this.accounts.find(login);
		if (account === null) {
			throw notFound(`Користувача ${login} не знайдено`);
		}
		return account;
	}

	private kindOf(account: LinuxAccount, groups: string[], uidMin: number): UserKind {
		if (account.uid === 0 || groups.some((group) => adminGroups.has(group))) {
			return 'admin';
		}
		if (account.uid < uidMin || account.uid === 65534) {
			return 'system';
		}
		return noLogin.test(account.shell) ? 'service' : 'regular';
	}

	private blockReason(account: LinuxAccount, kind: UserKind, isLocked: boolean): string | null {
		if (account.uid === 0) {
			return 'Вхід під root заборонено завжди';
		}
		if (kind === 'system' || kind === 'service') {
			return 'Системні та сервісні облікові записи не можуть входити в панель';
		}
		if (noLogin.test(account.shell)) {
			return 'Користувач без оболонки (nologin)';
		}
		if (isLocked) {
			return 'Обліковий запис заблоковано';
		}
		return null;
	}

	// login → the service that runs as it (User= in the unit).
	private async servicesByUser(): Promise<Map<string, { name: string; isRunning: boolean }>> {
		const units = await this.systemd.show(await this.systemd.listServiceUnits(), ['User', 'ActiveState']);
		const result = new Map<string, { name: string; isRunning: boolean }>();
		for (const unit of units) {
			if (unit.User && unit.User !== 'root' && !result.has(unit.User)) {
				result.set(unit.User, { name: unit.Id.replace(/\.service$/, ''), isRunning: unit.ActiveState === 'active' });
			}
		}
		return result;
	}
}
