import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { confirmTotpReplace, replaceTotp } from '../../api/auth';
import { queryKeys } from '../../api/keys';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import { applyServerErrors } from '../../components/form/serverErrors';
import { useNotify } from '../../components/notifications/context';
import TotpInput from '../../components/TotpInput';
import { TotpSetupDetails } from '../AuthPage';

// A new secret for another phone: the old one keeps working until the new code is confirmed.
export default function ReplaceTotpPage() {
	const [code, setCode] = useState('');
	const [attempt, setAttempt] = useState(0);
	const [isSending, setIsSending] = useState(false);
	const [formError, setFormError] = useState<string | null>(null);
	const navigate = useNavigate();
	const notify = useNotify();
	const queryClient = useQueryClient();

	const start = useMutation({ mutationFn: replaceTotp });
	const setup = start.data ?? null;

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (setup === null) {
			start.mutate();
			return;
		}
		if (code.length !== 6) {
			setFormError('Введіть 6 цифр із нового застосунку');
			return;
		}
		setIsSending(true);
		setFormError(null);
		try {
			await confirmTotpReplace(code);
			await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
			notify({ type: 'success', title: 'Новий пристрій підключено', message: 'Старі коди й резервні коди більше не діють' });
			void navigate('/settings');
		} catch (error) {
			setFormError(applyServerErrors(error, () => undefined) ?? 'Код не підійшов');
			setCode('');
			setAttempt((value) => value + 1);
		} finally {
			setIsSending(false);
		}
	}

	return (
		<FormPage backTo="/settings" backLabel="Налаштування" title="Інший пристрій для 2FA" submitLabel={setup === null ? 'Створити новий ключ' : 'Підключити'} onSubmit={(event) => void submit(event)} isSubmitting={isSending || start.isPending} formError={formError}>
			<FormSection title="1. Новий застосунок">
				{setup === null
					? <p className="text-sm text-base-content/70">Панель створить новий секретний ключ і резервні коди. Старий пристрій діятиме, доки ви не підтвердите код із нового.</p>
					: <TotpSetupDetails setup={setup} />}
			</FormSection>
			{setup && (
				<FormSection title="2. Перевірка">
					<FormField label="Код з нового застосунку" hint="Поки код не підтверджено, діє старий пристрій">
						<TotpInput key={attempt} onChange={setCode} onComplete={setCode} />
					</FormField>
				</FormSection>
			)}
		</FormPage>
	);
}
