import { TbArrowLeft, TbMapOff } from 'react-icons/tb';
import { Link } from 'react-router';
import StandaloneFrame from '../components/StandaloneFrame';

export default function NotFoundPage() {
	return (
		<StandaloneFrame icon={TbMapOff} title="Сторінку не знайдено" aside="404" footer="Перевірте адресу або перейдіть на дашборд">
			<p className="text-sm text-base-content/70">Сторінки за цією адресою немає: можливо, її перенесли або в посиланні помилка.</p>
			<Link to="/" className="btn btn-primary btn-sm self-start mt-4">
				<TbArrowLeft className="size-4" />
				На дашборд
			</Link>
		</StandaloneFrame>
	);
}
