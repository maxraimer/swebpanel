import FormField from '../../components/form/FormField';
import FormPage from '../../components/form/FormPage';
import FormSection from '../../components/form/FormSection';
import PreviewCard from '../../components/form/PreviewCard';

// Design-only: the form does not submit anything yet.
const siteTypes = [
	{ id: 'proxy', title: 'Проксі на порт', description: 'Node.js, Docker, будь-який HTTP-сервіс' },
	{ id: 'static', title: 'Статичні файли', description: 'HTML, зібраний фронтенд' },
	{ id: 'php', title: 'PHP-FPM', description: 'WordPress, Laravel' },
];

const config = `server {
    listen 443 ssl;
    http2 on;
    server_name app.example.com;

    ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;

    client_max_body_size 20m;

    location / {
        proxy_pass http://127.0.0.1:4001;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}`;

export default function NewSitePage() {
	const aside = (
		<>
			<PreviewCard title="Конфігурація" code={config} />
			<p className="text-xs text-base-content/50">Перед застосуванням виконується nginx -t. Якщо перевірка не пройде, зміни не застосуються.</p>
		</>
	);

	return (
		<FormPage backTo="/web-servers" backLabel="Веб-сервери" title="Новий сайт nginx" submitLabel="Створити й застосувати" confirmAction="Створити конфігурацію nginx app.example.com.conf і перезавантажити nginx" aside={aside}>
			<FormSection title="Тип сайту">
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-4">
					{siteTypes.map((type) => (
						<label key={type.id} className="flex flex-col gap-1 p-4 rounded-box border border-base-content/10 cursor-pointer hover:border-base-content/25 has-checked:border-primary has-checked:bg-primary/10">
							<span className="flex items-center justify-between text-sm font-semibold">
								{type.title}
								<input type="radio" name="site-type" className="radio radio-xs radio-primary" defaultChecked={type.id === 'proxy'} />
							</span>
							<span className="text-xs text-base-content/50">{type.description}</span>
						</label>
					))}
				</div>
			</FormSection>

			<FormSection title="Основне">
				<FormField label="Домени" hint="Через пробіл. Перший стане назвою файлу конфігурації">
					<input type="text" className="input input-sm w-full bg-base-300 font-mono" defaultValue="app.example.com" />
				</FormField>
				<FormField label="Куди проксувати" hint="Порт проекту на 127.0.0.1">
					<select className="select select-sm w-full max-w-sm bg-base-300 font-mono" defaultValue="4001">
						<option value="4000">example-api — 4000</option>
						<option value="4001">staging — 4001</option>
						<option value="3001">monitoring — 3001</option>
					</select>
				</FormField>
			</FormSection>

			<FormSection title="Параметри">
				<FormField label="HTTPS" hint="Сертифікат Let's Encrypt і переадресація з http://">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="HTTPS" />
				</FormField>
				<FormField label="WebSocket" hint="Заголовки Upgrade і Connection для проксі">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="WebSocket" />
				</FormField>
				<FormField label="Максимальний розмір запиту" hint="client_max_body_size, для завантаження файлів">
					<select className="select select-sm w-40 bg-base-300" defaultValue="20m">
						<option value="1m">1 МБ</option>
						<option value="20m">20 МБ</option>
						<option value="100m">100 МБ</option>
						<option value="1g">1 ГБ</option>
					</select>
				</FormField>
				<FormField label="Увімкнути одразу" hint="Створити посилання в sites-enabled">
					<input type="checkbox" className="toggle toggle-sm toggle-success" defaultChecked aria-label="Увімкнути одразу" />
				</FormField>
			</FormSection>
		</FormPage>
	);
}
