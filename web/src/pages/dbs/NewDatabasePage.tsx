import { useState } from 'react';
import type { IconType } from 'react-icons';
import { TbBrandCouchdb, TbBrandMongodb, TbBrandMysql, TbCopy, TbDatabase, TbFileDatabase, TbRefresh } from 'react-icons/tb';
import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
type Engine = 'postgres' | 'mysql' | 'mongodb' | 'couchdb' | 'sqlite';

const engines: { id: Engine; title: string; version: string; icon: IconType; note?: string }[] = [
	{ id: 'postgres', title: 'PostgreSQL', version: '16.4', icon: TbDatabase },
	{ id: 'mysql', title: 'MySQL', version: '8.0', icon: TbBrandMysql, note: 'сервер зупинено, буде запущено' },
	{ id: 'mongodb', title: 'MongoDB', version: '7.0', icon: TbBrandMongodb },
	{ id: 'couchdb', title: 'CouchDB', version: '3.4', icon: TbBrandCouchdb },
	{ id: 'sqlite', title: 'SQLite', version: 'файл', icon: TbFileDatabase },
];

function connectionString(engine: Engine, name: string): string {
	switch (engine) {
		case 'postgres':
			return `postgresql://${name}:••••••••@127.0.0.1:5432/${name}`;
		case 'mysql':
			return `mysql://${name}:••••••••@127.0.0.1:3306/${name}`;
		case 'mongodb':
			return `mongodb://${name}:••••••••@127.0.0.1:27017/${name}?authSource=${name}`;
		case 'couchdb':
			return `http://${name}:••••••••@127.0.0.1:5984/${name}`;
		case 'sqlite':
			return `file:/srv/minecraft/data/${name}.db`;
	}
}

function EngineIcon({ icon: Icon }: { icon: IconType }) {
	return <Icon className="size-5" />;
}

function ServerFields({ engine }: { engine: Exclude<Engine, 'sqlite'> }) {
	const ownerHint = {
		postgres: 'Роль з повними правами лише на цю базу',
		mysql: 'Користувач з правами ALL PRIVILEGES лише на цю базу',
		mongodb: 'Користувач з роллю readWrite на цю базу',
		couchdb: 'Член бази (members) з правом читати й писати документи',
	}[engine];

	return (
		<>
			<FormSection title="Власник" description={ownerHint}>
				<FormField label="Користувач">
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="radio" name="owner" className="radio radio-xs" defaultChecked />
						Створити нового
					</label>
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" defaultValue="cs2_stats" />
					<label className="flex items-center gap-2 text-sm cursor-pointer">
						<input type="radio" name="owner" className="radio radio-xs" />
						Використати існуючого
					</label>
				</FormField>
				<FormField label="Пароль" hint="Згенерований автоматично. Буде показаний один раз після створення">
					<div className="join w-full max-w-sm">
						<input type="text" className="input input-sm join-item flex-1 bg-base-300 font-mono" defaultValue="q7Vt-29xL-mP4c-Rk8w" readOnly />
						<button className="btn btn-neutral btn-sm join-item btn-square" aria-label="Згенерувати інший пароль" title="Згенерувати інший">
							<TbRefresh className="size-4" />
						</button>
					</div>
				</FormField>
			</FormSection>

			<FormSection title="Доступ">
				<FormField label="Звідки підключатися" hint="Зовнішній доступ до бази відкривати не варто">
					<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="local">
						<option value="local">Лише з цього сервера</option>
						<option value="lan">З локальної мережі 10.0.0.0/24</option>
					</select>
				</FormField>
			</FormSection>
		</>
	);
}

function SqliteFields() {
	return (
		<FormSection title="Файл" description="SQLite не має сервера і користувачів: база — це файл, доступ до якого визначають права теки">
			<FormField label="Шлях до файлу" hint="Зазвичай усередині теки проекту">
				<input type="text" className="input input-sm w-full bg-base-300 font-mono" defaultValue="/srv/minecraft/data/cs2_stats.db" />
			</FormField>
			<FormField label="Власник файлу" hint="Береться з проекту: процес проекту має право писати у файл">
				<input type="text" className="input input-sm w-40 bg-base-300 font-mono" value="minecraft" readOnly />
			</FormField>
			<FormField label="Режим WAL" hint="Швидше при одночасному читанні й записі. Рекомендовано">
				<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Режим WAL" />
			</FormField>
		</FormSection>
	);
}

export default function NewDatabasePage() {
	const [engine, setEngine] = useState<Engine>('mongodb');
	const name = 'cs2_stats';
	const selected = engines.find((item) => item.id === engine);

	const aside = (
		<>
			<PreviewCard title={engine === 'sqlite' ? 'Шлях для застосунку' : 'Рядок підключення'}>
				<div className="flex items-start gap-2 p-3 rounded-box bg-base-200">
					<span className="flex-1 min-w-0 font-mono text-xs break-all text-base-content/80">{connectionString(engine, name)}</span>
					<button className="btn btn-ghost btn-xs btn-square" aria-label="Копіювати" title="Копіювати">
						<TbCopy className="size-3.5" />
					</button>
				</div>
			</PreviewCard>
			<p className="text-xs text-base-content/50">
				{'Якщо вибрано проект, значення буде записано в його '}
				<span className="font-mono">.env</span>
				{' як DATABASE_URL.'}
			</p>
		</>
	);

	return (
		<FormPage backTo="/dbs" backLabel="Бази даних" title="Нова база даних" submitLabel="Створити базу" confirmAction={`Створити базу ${selected?.title ?? ''} ${name}`} aside={aside}>
			<FormSection title="СУБД">
				<div className="grid grid-cols-2 sm:grid-cols-5 gap-3 py-4">
					{engines.map((item) => (
						<label key={item.id} className={`flex flex-col items-center gap-1 p-3 rounded-box border text-center cursor-pointer ${engine === item.id ? 'border-primary bg-primary/10' : 'border-base-content/10 hover:border-base-content/25'}`}>
							<span className={engine === item.id ? 'text-primary' : 'text-base-content/60'}>
								<EngineIcon icon={item.icon} />
							</span>
							<span className="text-sm font-semibold">{item.title}</span>
							<span className="text-xs text-base-content/50">{item.version}</span>
							<input type="radio" name="engine" className="sr-only" checked={engine === item.id} onChange={() => setEngine(item.id)} />
						</label>
					))}
				</div>
				{selected?.note && <p className="pb-4 -mt-1 text-xs text-warning">{`${selected.title}: ${selected.note}`}</p>}
			</FormSection>

			<FormSection title="База">
				<FormField label="Назва" hint="Латиниця, цифри й підкреслення">
					<input type="text" className="input input-sm w-full max-w-sm bg-base-300 font-mono" defaultValue={name} />
				</FormField>
				<FormField label="Проект" hint={engine === 'sqlite' ? 'Від нього залежить тека і власник файлу' : 'Необов\'язково'}>
					<select className="select select-sm w-full max-w-sm bg-base-300" defaultValue="minecraft">
						<option value="">Не прив'язувати</option>
						<option value="cs2">cs2</option>
						<option value="minecraft">minecraft</option>
						<option value="example-api">example-api</option>
					</select>
				</FormField>
				<FormField label="Резервні копії" hint="Додати базу до щоденного резервного копіювання">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Резервні копії" />
				</FormField>
			</FormSection>

			{engine === 'sqlite' ? <SqliteFields /> : <ServerFields engine={engine} />}
		</FormPage>
	);
}
