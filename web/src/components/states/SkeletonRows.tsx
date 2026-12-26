// Loading placeholder for a table body: put it inside <tbody> instead of the real rows.
// Widths vary per column and row so the placeholder does not look like a striped grid.
const widths = ['w-32', 'w-20', 'w-24', 'w-16', 'w-28', 'w-12'];

// `cellClassNames` repeats the responsive classes of columns hidden on narrow screens.
export default function SkeletonRows({ columns, rows = 6, cellClassNames = [] }: { columns: number; rows?: number; cellClassNames?: (string | undefined)[] }) {
	return (
		<>
			{Array.from({ length: rows }, (_, row) => (
				<tr key={row} aria-hidden="true">
					{Array.from({ length: columns }, (__, column) => (
						<td key={column} className={cellClassNames[column]}>
							<div className={`skeleton h-4 max-w-full ${widths[(row + column * 2) % widths.length]}`} />
						</td>
					))}
				</tr>
			))}
		</>
	);
}
