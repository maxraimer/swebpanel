import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { TbArrowLeft, TbCopy, TbDeviceMobile, TbDoor, TbDownload, TbLock, TbUser } from 'react-icons/tb';
import { useNavigate, useSearchParams } from 'react-router';
import type { TotpSetupResponse } from 'swebpanel-shared';
import { ApiError } from '../api/ApiError';
import { login, sendTotp, startTotpSetup } from '../api/auth';
import TotpInput from '../components/TotpInput';

type Step = 'password' | 'totp' | 'totp-setup';

function errorText(error: unknown): string {
	if (error instanceof ApiError) {
		return error.details?.code ?? error.message;
	}
	return error instanceof Error ? error.message : 'Не вдалося увійти';
}

// Only paths inside the panel: "?next=//evil.example" must not send the user away.
function safeNext(value: string | null): string {
	return value !== null && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/login') ? value : '/';
}

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<div className="flex justify-center items-center w-screen min-h-screen bg-base-300 p-4">
			<fieldset className="fieldset bg-base-200 border-base-300 rounded-box w-sm max-w-full border p-4">
				<legend className="fieldset-legend text-lg font-bold bg-primary text-accent-content py-1 px-4 rounded">{title}</legend>
				{children}
			</fieldset>
		</div>
	);
}

function ErrorLine({ text }: { text: string | null }) {
	return <p className={`text-xs min-h-4 ${text === null ? 'invisible' : 'text-error'}`} role="alert">{text ?? ' '}</p>;
}

function PasswordStep({ onDone }: { onDone: (next: Step) => void }) {
	const [loginValue, setLoginValue] = useState('');
	const [password, setPassword] = useState('');
	const [isSending, setIsSending] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [isExpired] = useState(() => sessionStorage.getItem('session-expired') === '1');

	useEffect(() => {
		sessionStorage.removeItem('session-expired');
	}, []);

	async function submit(event: React.FormEvent) {
		event.preventDefault();
		setIsSending(true);
		setError(null);
		try {
			const result = await login({ login: loginValue.trim(), password });
			onDone(result.next);
		} catch (caught) {
			setError(errorText(caught));
			setPassword('');
			setIsSending(false);
		}
	}

	return (
		<Frame title="Вхід">
			<form className="flex flex-col" onSubmit={(event) => void submit(event)}>
				{isExpired && <div role="status" className="alert alert-soft alert-warning text-xs py-2 mb-2">Сесія закінчилась, увійдіть знову</div>}

				<label className="label mt-1" htmlFor="login"><TbUser />Логін</label>
				<input id="login" type="text" className="input w-full" placeholder="Користувач сервера" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus value={loginValue} onChange={(event) => setLoginValue(event.target.value)} />

				<label className="label mt-3" htmlFor="password"><TbLock />Пароль</label>
				<input id="password" type="password" className="input w-full" placeholder="Пароль від облікового запису" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />

				<button type="submit" className="btn btn-neutral mt-4" disabled={isSending || loginValue.trim() === '' || password === ''}>
					{isSending ? <span className="loading loading-spinner loading-xs" /> : <TbDoor />}
					Увійти
				</button>
				<ErrorLine text={error} />

				<p className="mt-1 text-xs text-base-content/50">Використовуйте обліковий запис Linux, якому дозволено доступ до панелі.</p>
			</form>
		</Frame>
	);
}

function CodeStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
	const [isRecovery, setIsRecovery] = useState(false);
	const [recoveryCode, setRecoveryCode] = useState('');
	const [isSending, setIsSending] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [error, setError] = useState<string | null>(null);

	async function submit(code: string) {
		if (isSending) {
			return;
		}
		setIsSending(true);
		try {
			await sendTotp(code);
			onDone();
		} catch (caught) {
			setError(errorText(caught));
			setIsSending(false);
			setAttempt((value) => value + 1);
		}
	}

	function submitRecovery(event: React.FormEvent) {
		event.preventDefault();
		void submit(recoveryCode.trim().toLowerCase());
	}

	function switchMode() {
		setIsRecovery(!isRecovery);
		setError(null);
	}

	const hint = isRecovery ? 'Введіть один із резервних кодів. Кожен працює лише раз.' : 'Введіть код із застосунку-автентифікатора.';

	return (
		<Frame title="Код 2FA">
			<p className="text-sm text-base-content/70 mb-3">{hint}</p>

			{isRecovery
				? (
						<form className="flex flex-col gap-2" onSubmit={submitRecovery}>
							<input type="text" className="input w-full font-mono" placeholder="xxxx-xxxx" autoComplete="off" autoFocus value={recoveryCode} onChange={(event) => setRecoveryCode(event.target.value)} />
							<button type="submit" className="btn btn-neutral" disabled={isSending || recoveryCode.trim().length < 9}>
								{isSending && <span className="loading loading-spinner loading-xs" />}
								Увійти
							</button>
						</form>
					)
				: (
						<div className="flex flex-col items-center gap-2">
							<TotpInput key={attempt} autoFocus hasError={error !== null} onComplete={(code) => void submit(code)} />
							{isSending && <span className="loading loading-spinner loading-sm" />}
						</div>
					)}
			<ErrorLine text={error} />

			<div className="flex justify-between mt-2">
				<button type="button" className="btn btn-ghost btn-xs" onClick={onBack}><TbArrowLeft />Інший обліковий запис</button>
				<button type="button" className="btn btn-ghost btn-xs" onClick={switchMode}>
					{isRecovery ? 'Код із застосунку' : 'Резервний код'}
				</button>
			</div>
		</Frame>
	);
}

export function RecoveryCodes({ codes }: { codes: string[] }) {
	const text = codes.join('\n');
	const href = `data:text/plain;charset=utf-8,${encodeURIComponent(`Резервні коди swebpanel\n\n${text}\n`)}`;

	return (
		<div className="rounded-box bg-base-300 p-3">
			<ul className="grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm">
				{codes.map((code) => <li key={code}>{code}</li>)}
			</ul>
			<div className="flex gap-2 mt-3">
				<button type="button" className="btn btn-neutral btn-xs" onClick={() => void navigator.clipboard.writeText(text)}><TbCopy />Копіювати</button>
				<a className="btn btn-neutral btn-xs" href={href} download="swebpanel-recovery-codes.txt"><TbDownload />Завантажити</a>
			</div>
		</div>
	);
}

export function TotpSetupDetails({ setup }: { setup: TotpSetupResponse }) {
	const [qr, setQr] = useState<string | null>(null);

	useEffect(() => {
		let isCurrent = true;
		void QRCode.toDataURL(setup.uri, { margin: 1, width: 192 }).then((url) => {
			if (isCurrent) {
				setQr(url);
			}
		});
		return () => {
			isCurrent = false;
		};
	}, [setup.uri]);

	return (
		<div className="flex flex-col gap-3">
			<div className="flex gap-4 items-center">
				<div className="size-48 shrink-0 rounded-box bg-white grid place-items-center">
					{qr === null ? <span className="loading loading-spinner" /> : <img src={qr} alt="QR-код для застосунку-автентифікатора" className="size-48 rounded-box" />}
				</div>
				<div className="text-xs text-base-content/70 flex flex-col gap-2 min-w-0">
					<p>Відскануйте код у Google Authenticator, Aegis, 1Password чи іншому застосунку.</p>
					<p>Або введіть ключ вручну:</p>
					<code className="font-mono text-base-content break-all select-all">{setup.secret}</code>
				</div>
			</div>
			<div>
				<p className="text-sm mb-1">Резервні коди</p>
				<p className="text-xs text-base-content/50 mb-2">Збережіть їх: кожен заміняє код із телефону один раз, якщо телефон загубиться.</p>
				<RecoveryCodes codes={setup.recoveryCodes} />
			</div>
		</div>
	);
}

function SetupStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
	const [setup, setSetup] = useState<TotpSetupResponse | null>(null);
	const [isSaved, setIsSaved] = useState(false);
	const [isSending, setIsSending] = useState(false);
	const [attempt, setAttempt] = useState(0);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let isCurrent = true;
		startTotpSetup().then((result) => {
			if (isCurrent) {
				setSetup(result);
			}
		}, (caught: unknown) => {
			if (isCurrent) {
				setError(errorText(caught));
			}
		});
		return () => {
			isCurrent = false;
		};
	}, []);

	async function submit(code: string) {
		setIsSending(true);
		try {
			await sendTotp(code);
			onDone();
		} catch (caught) {
			setError(errorText(caught));
			setIsSending(false);
			setAttempt((value) => value + 1);
		}
	}

	return (
		<Frame title="Налаштування 2FA">
			<p className="text-sm text-base-content/70 mb-3 flex gap-2"><TbDeviceMobile className="size-5 shrink-0" />Вхід у панель вимагає код із застосунку-автентифікатора. Підключіть його зараз.</p>
			{setup === null ? <div className="grid place-items-center h-48">{error === null && <span className="loading loading-spinner" />}</div> : <TotpSetupDetails setup={setup} />}

			<label className="flex items-center gap-2 mt-3 text-sm cursor-pointer">
				<input type="checkbox" className="checkbox checkbox-sm" checked={isSaved} onChange={(event) => setIsSaved(event.target.checked)} />
				Я зберіг резервні коди
			</label>

			<div className={`flex flex-col items-center gap-2 mt-3 ${isSaved && setup !== null ? '' : 'opacity-40 pointer-events-none'}`}>
				<span className="text-sm">Перший код із застосунку</span>
				<TotpInput key={attempt} hasError={error !== null} onComplete={(code) => void submit(code)} />
				{isSending && <span className="loading loading-spinner loading-sm" />}
			</div>
			<ErrorLine text={error} />

			<button type="button" className="btn btn-ghost btn-xs self-start" onClick={onBack}><TbArrowLeft />Інший обліковий запис</button>
		</Frame>
	);
}

export default function AuthPage() {
	const [step, setStep] = useState<Step>('password');
	const [searchParams] = useSearchParams();
	const navigate = useNavigate();

	function finish() {
		void navigate(safeNext(searchParams.get('next')), { replace: true });
	}

	if (step === 'totp') {
		return <CodeStep onBack={() => setStep('password')} onDone={finish} />;
	}
	if (step === 'totp-setup') {
		return <SetupStep onBack={() => setStep('password')} onDone={finish} />;
	}
	return <PasswordStep onDone={setStep} />;
}
