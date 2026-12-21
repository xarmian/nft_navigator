export const TOOLS = {
	wheel: 'Wheel',
	randomizer: 'Randomizer',
	randomSales: 'Random sales'
} as const;

export type Tool = keyof typeof TOOLS;

/** One name for each line that is not empty. A name that is there twice has two chances. */
export function readNames(text: string): string[] {
	return text.split('\n').filter((name) => name.trim() !== '');
}

export function shuffle<T>(list: readonly T[], random: () => number = Math.random): T[] {
	const names = [...list];
	for (let i = names.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[names[i], names[j]] = [names[j], names[i]];
	}
	return names;
}

// ---- The wheel ----

export const WHEEL_RADIUS = 250;

export type Slice = { name: string; chances: number; from: number; to: number; path: string };

const at = (angle: number) =>
	`${(Math.sin(angle) * WHEEL_RADIUS).toFixed(2)} ${(-Math.cos(angle) * WHEEL_RADIUS).toFixed(2)}`;

function slicePath(from: number, to: number): string {
	const large = to - from > Math.PI ? 1 : 0;
	const radius = `A${WHEEL_RADIUS} ${WHEEL_RADIUS} 0`;
	// An arc that ends where it starts would not be drawn, so a whole circle takes two.
	if (to - from > 2 * Math.PI - 1e-9) {
		return `M${at(0)}${radius} 1 1 ${at(Math.PI)}${radius} 1 1 ${at(0)}Z`;
	}
	return `M0 0L${at(from)}${radius} ${large} 1 ${at(to)}Z`;
}

/** The parts of the wheel, as angles clockwise from the top, as wide as their chances. */
export function slices(names: string[]): Slice[] {
	const chances = new Map<string, number>();
	for (const name of names) chances.set(name, (chances.get(name) ?? 0) + 1);
	const angle = (count: number) => (count / names.length) * 2 * Math.PI;
	let before = 0;
	return [...chances].map(([name, count]) => {
		const from = angle(before);
		const to = angle((before += count));
		return { name, chances: count, from, to, path: slicePath(from, to) };
	});
}

/** The wheel turns once every two seconds and stops at a random moment after 10 to 12 seconds. */
export function spinTime(random: () => number = Math.random): number {
	return random() * 2000 + 10000;
}

export function turnAfter(milliseconds: number): number {
	return (milliseconds / 2000) * 360;
}

/** Who is at the pointer, on the right, once the wheel has turned this many degrees. */
export function atPointer(wheel: Slice[], degrees: number): string | null {
	const angle = ((((90 - degrees) % 360) + 360) % 360) * (Math.PI / 180);
	return (
		(wheel.find((slice) => angle >= slice.from && angle < slice.to) ?? wheel.at(-1))?.name ?? null
	);
}

// ---- The randomizer ----

export const STEP = 100;

/** Whole seconds, from 3 to 10. */
export function walkSeconds(random: () => number = Math.random): number {
	return Math.floor(random() * 8) + 3;
}

// ---- Random sales ----

/** A node as the list of the network gives it: health, version and addresses by position. */
type NodeRow = unknown[];

/** Which addresses have a node that counts. The last node of an address decides. */
export function healthByAddress(rows: NodeRow[]): Map<string, boolean> {
	const health = new Map<string, boolean>();
	for (const row of rows) {
		const good = Number(row[2]) >= 5.0 && row[13] === '3.22.1';
		for (const address of (row[11] as string[] | null) ?? []) health.set(address, good);
	}
	return health;
}

export function qualifies(
	seller: string,
	status: Map<string, string>,
	health: Map<string, boolean>
): boolean {
	return status.get(seller) === 'Online' && health.get(seller) === true;
}

export function pickOne<T>(list: readonly T[], random: () => number = Math.random): T | null {
	return list[Math.floor(random() * list.length)] ?? null;
}
