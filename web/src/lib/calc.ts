// Calculator: a small recursive-descent parser, so typed text is never run as code. Supports
// + - × ÷ ^, parentheses, x% (x/100), "mod", functions (sqrt, abs, sin, cos, tan, asin, acos, atan,
// ln, log, exp, round, floor, ceil) and the constants pi and e. Trig works in radians.

const FUNCS: Record<string, (x: number) => number> = {
	sqrt: Math.sqrt,
	abs: Math.abs,
	sin: Math.sin,
	cos: Math.cos,
	tan: Math.tan,
	asin: Math.asin,
	acos: Math.acos,
	atan: Math.atan,
	ln: Math.log,
	log: Math.log10,
	exp: Math.exp,
	round: Math.round,
	floor: Math.floor,
	ceil: Math.ceil,
};
const CONSTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E };

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function tokenize(src: string): Tok[] {
	const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/,/g, "");
	const out: Tok[] = [];
	let i = 0;
	while (i < s.length) {
		const c = s[i];
		if (/\s/.test(c)) i++;
		else if (/[\d.]/.test(c)) {
			const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
			if (!m) throw new Error(`"${c}" isn't a number`);
			out.push({ t: "num", v: Number(m[0]) });
			i += m[0].length;
		} else if (/[a-zπ]/i.test(c)) {
			const m = /^[a-zπ]+/i.exec(s.slice(i))!;
			out.push({ t: "id", v: m[0].toLowerCase() });
			i += m[0].length;
		} else if ("+-*/^%()".includes(c)) {
			out.push({ t: "op", v: c });
			i++;
		} else throw new Error(`"${c}" can't be used here`);
	}
	return out;
}

/** Evaluates an expression. Throws an Error with a plain message when it can't. */
export function calculate(src: string): number {
	const toks = tokenize(src);
	let p = 0;
	const peek = () => toks[p];
	const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
	const expect = (v: string) => {
		if (!isOp(v)) throw new Error(v === ")" ? "A bracket isn't closed" : `Expected "${v}"`);
		p++;
	};
	const expr = (): number => {
		let v = term();
		while (isOp("+") || isOp("-")) v = (toks[p++].v === "+" ? 1 : -1) * term() + v;
		return v;
	};
	const term = (): number => {
		let v = power();
		for (;;) {
			if (isOp("*")) (p++, (v *= power()));
			else if (isOp("/")) {
				p++;
				const d = power();
				if (d === 0) throw new Error("Can't divide by zero");
				v /= d;
			} else if (peek()?.t === "id" && peek()!.v === "mod") {
				p++;
				const d = power();
				if (d === 0) throw new Error("Can't divide by zero");
				v %= d;
			} else return v;
		}
	};
	const power = (): number => {
		const b = unary();
		if (isOp("^")) {
			p++;
			return b ** power();
		}
		return b;
	};
	const unary = (): number => {
		if (isOp("-")) return p++, -unary();
		if (isOp("+")) return p++, unary();
		let v = primary();
		while (isOp("%")) (p++, (v /= 100));
		return v;
	};
	const primary = (): number => {
		const t = toks[p++];
		if (!t) throw new Error("The sum isn't finished");
		if (t.t === "num") return t.v;
		if (t.t === "op" && t.v === "(") {
			const v = expr();
			expect(")");
			return v;
		}
		if (t.t === "id") {
			if (t.v in CONSTS) return CONSTS[t.v];
			const f = FUNCS[t.v];
			if (!f) throw new Error(`"${t.v}" isn't a function this calculator knows`);
			expect("(");
			const v = expr();
			expect(")");
			return f(v);
		}
		throw new Error(`"${t.v}" is in the wrong place`);
	};
	if (!toks.length) throw new Error("Type a sum, like 12 × (3 + 4)");
	const v = expr();
	if (p < toks.length) throw new Error(`"${toks[p].v}" is in the wrong place`);
	if (!Number.isFinite(v)) throw new Error("The answer is too large or undefined");
	return v;
}

/** Formats a result without float noise: 0.1 + 0.2 shows as 0.3. */
export function formatNumber(v: number) {
	if (Math.abs(v) >= 1e15 || (v !== 0 && Math.abs(v) < 1e-9)) return v.toExponential(6).replace(/\.?0+e/, "e");
	return String(Number(v.toPrecision(12)));
}
