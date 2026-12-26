import { TbArrowLeft, TbLockAccess } from 'react-icons/tb';
import { Link } from 'react-router';
import StandaloneFrame from '../components/StandaloneFrame';

export default function NotAuthorizedPage() {
	return (
		<StandaloneFrame icon={TbLockAccess} title="Немає доступу" aside="403" footer="Доступ до панелі видають на сторінці «Користувачі»">
			<p className="text-sm text-base-content/70">У вашого облікового запису немає доступу до цієї сторінки.</p>
			<Link to="/" className="btn btn-primary btn-sm self-start mt-4">
				<TbArrowLeft className="size-4" />
				На дашборд
			</Link>
		</StandaloneFrame>
	);
}
