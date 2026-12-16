export default function NotFoundPage() {
	return (
		<div className="flex justify-center items-center w-screen h-screen bg-base-300">
			<div>
				<h1 className="text-4xl font-bold mb-4"><span className="px-4 bg-warning text-warning-content rounded-lg">404</span> Cторінку не знайдено</h1>
				<p className="text-lg text-gray-600">На жаль, сторінка, яку ви шукаєте, не існує.</p>
			</div>
		</div>
	);
}
