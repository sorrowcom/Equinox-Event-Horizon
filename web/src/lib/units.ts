// Unit converter tables. Each unit is its size in the category's base unit; temperature has offsets.

export type UnitCategory = { id: string; name: string; units: { id: string; name: string; f: number }[] };

export const UNIT_CATEGORIES: UnitCategory[] = [
	{
		id: "length",
		name: "Length",
		units: [
			{ id: "mm", name: "Millimetres", f: 0.001 },
			{ id: "cm", name: "Centimetres", f: 0.01 },
			{ id: "m", name: "Metres", f: 1 },
			{ id: "km", name: "Kilometres", f: 1000 },
			{ id: "in", name: "Inches", f: 0.0254 },
			{ id: "ft", name: "Feet", f: 0.3048 },
			{ id: "yd", name: "Yards", f: 0.9144 },
			{ id: "mi", name: "Miles", f: 1609.344 },
			{ id: "nmi", name: "Nautical miles", f: 1852 },
		],
	},
	{
		id: "mass",
		name: "Weight",
		units: [
			{ id: "mg", name: "Milligrams", f: 0.000001 },
			{ id: "g", name: "Grams", f: 0.001 },
			{ id: "kg", name: "Kilograms", f: 1 },
			{ id: "t", name: "Tonnes", f: 1000 },
			{ id: "oz", name: "Ounces", f: 0.028349523125 },
			{ id: "lb", name: "Pounds", f: 0.45359237 },
			{ id: "st", name: "Stones", f: 6.35029318 },
		],
	},
	{
		id: "temp",
		name: "Temperature",
		units: [
			{ id: "c", name: "Celsius", f: 1 },
			{ id: "f", name: "Fahrenheit", f: 1 },
			{ id: "k", name: "Kelvin", f: 1 },
		],
	},
	{
		id: "volume",
		name: "Volume",
		units: [
			{ id: "ml", name: "Millilitres", f: 0.001 },
			{ id: "l", name: "Litres", f: 1 },
			{ id: "m3", name: "Cubic metres", f: 1000 },
			{ id: "tsp", name: "Teaspoons (US)", f: 0.00492892159375 },
			{ id: "tbsp", name: "Tablespoons (US)", f: 0.01478676478125 },
			{ id: "cup", name: "Cups (US)", f: 0.2365882365 },
			{ id: "floz", name: "Fluid ounces (US)", f: 0.0295735295625 },
			{ id: "gal", name: "Gallons (US)", f: 3.785411784 },
			{ id: "ukgal", name: "Gallons (UK)", f: 4.54609 },
		],
	},
	{
		id: "area",
		name: "Area",
		units: [
			{ id: "cm2", name: "Square centimetres", f: 0.0001 },
			{ id: "m2", name: "Square metres", f: 1 },
			{ id: "ha", name: "Hectares", f: 10000 },
			{ id: "km2", name: "Square kilometres", f: 1e6 },
			{ id: "ft2", name: "Square feet", f: 0.09290304 },
			{ id: "ac", name: "Acres", f: 4046.8564224 },
			{ id: "mi2", name: "Square miles", f: 2589988.110336 },
		],
	},
	{
		id: "speed",
		name: "Speed",
		units: [
			{ id: "ms", name: "Metres per second", f: 1 },
			{ id: "kmh", name: "Kilometres per hour", f: 1 / 3.6 },
			{ id: "mph", name: "Miles per hour", f: 0.44704 },
			{ id: "kn", name: "Knots", f: 1852 / 3600 },
		],
	},
	{
		id: "data",
		name: "Data",
		units: [
			{ id: "b", name: "Bytes", f: 1 },
			{ id: "kb", name: "Kilobytes (1000)", f: 1e3 },
			{ id: "mb", name: "Megabytes (1000²)", f: 1e6 },
			{ id: "gb", name: "Gigabytes (1000³)", f: 1e9 },
			{ id: "tb", name: "Terabytes (1000⁴)", f: 1e12 },
			{ id: "kib", name: "Kibibytes (1024)", f: 1024 },
			{ id: "mib", name: "Mebibytes (1024²)", f: 1024 ** 2 },
			{ id: "gib", name: "Gibibytes (1024³)", f: 1024 ** 3 },
		],
	},
	{
		id: "time",
		name: "Time",
		units: [
			{ id: "s", name: "Seconds", f: 1 },
			{ id: "min", name: "Minutes", f: 60 },
			{ id: "h", name: "Hours", f: 3600 },
			{ id: "d", name: "Days", f: 86400 },
			{ id: "wk", name: "Weeks", f: 604800 },
			{ id: "yr", name: "Years (365.25 days)", f: 31557600 },
		],
	},
];

const toC: Record<string, (v: number) => number> = { c: (v) => v, f: (v) => ((v - 32) * 5) / 9, k: (v) => v - 273.15 };
const fromC: Record<string, (v: number) => number> = { c: (v) => v, f: (v) => (v * 9) / 5 + 32, k: (v) => v + 273.15 };

export function convert(cat: UnitCategory, from: string, to: string, v: number) {
	if (cat.id === "temp") return fromC[to](toC[from](v));
	const f = cat.units.find((u) => u.id === from)!.f;
	const t = cat.units.find((u) => u.id === to)!.f;
	return (v * f) / t;
}
