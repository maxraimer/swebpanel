export default function NotAuthorizedPage() {
	return (
		<div className="flex justify-center items-center w-screen h-screen bg-base-300">
			<div>
				<h1 className="text-4xl font-bold mb-4"><span className="px-4 bg-warning text-warning-content rounded-lg">404</span> Не доступно</h1>
				<p className="text-lg text-gray-600">На жаль, ви не маєте доступу до цієї сторінки.</p>
			</div>
		</div>
	);
}
