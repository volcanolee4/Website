/**
 * Meta-description builder shared by the prerender script and the React pages.
 *
 * Pure JS, no React imports: scripts/prerender-routes.mjs loads it under Node
 * while ProductDetailPage / CategoryPage import it through the @/ alias, and
 * both must produce the *identical* string. Keeping one copy is the only way to
 * guarantee that — two copies silently drift and the static HTML ends up with
 * a different description than the hydrated page (the bug that produced
 * "...OEM machining with." on /indexing-plunger/).
 *
 * Rules:
 *  - 120-160 chars, whole sentences only, never cut mid-sentence with "…".
 *  - A sentence is dropped rather than split; pads only fill a short result.
 *  - Duplicate spec fragments ("Metric sizes. Metric sizes.") are removed.
 */

export const DESC_MAX = 160;
export const DESC_MIN = 120;

/** Pads appended only when the description is still under MIN chars. */
export const DESC_PADS = [
	'Factory-direct from HYGOAL in Ningbo, China; quotation within 48 hours.',
	'HYGOAL, Ningbo, China.',
];

/** Words a sentence must not end on when it has to be trimmed. */
const DANGLING = new Set([
	'with', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'by', 'from',
	'as', 'via', 'per', 'into', 'the', 'a', 'an', 'our', 'your', 'their',
]);

export const cleanText = (s) => String(s || '').replace(/\s+/g, ' ').trim();

const stripTail = (s) => s.replace(/[\s.,;:·—–-]+$/, '').trimEnd();

/**
 * Trim an over-long single sentence: cut at the last word boundary under
 * DESC_MAX, then walk back over dangling function words so the result never
 * reads "... OEM machining with." A ". " sentence tail is left intact when the
 * cut already landed on a complete sentence.
 */
export function truncateSentence(text) {
	const full = cleanText(text);
	let cut = stripTail(full.slice(0, DESC_MAX).replace(/\s+\S*$/, ''));
	const words = cut ? cut.split(/\s+/) : [];
	while (words.length > 2) {
		const last = words[words.length - 1].toLowerCase().replace(/[^a-z-]/g, '');
		if (!DANGLING.has(last)) break;
		words.pop();
		cut = stripTail(words.join(' '));
	}
	return `${cut || stripTail(full.slice(0, DESC_MAX))}.`;
}

/**
 * Join whole sentences while they fit within DESC_MAX, pad a short result, and
 * trim only when a single source sentence is too long. `label` names the route
 * so a build-time warning points at the JSON field that has to be shortened.
 */
export function fitDescription(parts, label = '') {
	const where = label ? ` [${label}]` : '';
	const list = parts.map(cleanText).filter(Boolean);
	let out = '';
	for (const s of list) {
		const candidate = out ? `${out} ${s}` : s;
		if (candidate.length <= DESC_MAX) out = candidate;
	}
	// A single over-long source sentence must be trimmed, not dropped.
	if (!out && list.length) {
		const before = list[0].length;
		out = truncateSentence(list[0]);
		console.warn(
			`[meta]${where} source sentence is ${before} chars (> ${DESC_MAX}), trimmed to ${out.length}: ${out}`,
		);
	}
	for (const pad of DESC_PADS) {
		if (out.length >= DESC_MIN) break;
		if (out.includes(pad)) continue;
		const candidate = `${out} ${pad}`;
		if (candidate.length <= DESC_MAX) out = candidate;
	}
	if (out.length > DESC_MAX) {
		const before = out.length;
		out = truncateSentence(out);
		console.warn(`[meta]${where} ${before} chars after padding, trimmed to ${out.length}: ${out}`);
	}
	return out;
}

// "Non-locking type" vs spec "Non-locking": the trailing generic noun carries no
// information, so it is ignored when deciding whether a fragment is a repeat.
const GENERIC_TAIL = /\s+(?:type|types|version|design|style|variant|model)$/i;
const fragmentKey = (s) =>
	cleanText(s).replace(/[.\u00b7]+$/, '').replace(GENERIC_TAIL, '').toLowerCase();

/**
 * Second and later summary lines, minus anything the spec line already says.
 * Dedupe is per "·"-separated fragment and per sentence, not whole-string:
 * spec "Knurled knob · Metric sizes" + summary "Metric sizes" used to be
 * emitted twice ("Metric sizes. Metric sizes.") because the old check only
 * compared the full strings for equality.
 */
export function summaryExtra(detail, spec) {
	const lines = (detail?.summary || '')
		.split('\n')
		.slice(1)
		.map((line) => cleanText(line))
		.filter(Boolean);
	if (!lines.length) return '';

	const specText = cleanText(spec).toLowerCase();
	const seen = new Set(specText.split(/\s*·\s*/).map(fragmentKey).filter(Boolean));

	const kept = [];
	for (const sentence of lines) {
		const fragments = sentence.split(/\s*·\s*/).map((f) => f.trim()).filter(Boolean);
		const keep = fragments.filter((f) => {
			const key = fragmentKey(f);
			if (!key) return false;
			if (seen.has(key)) return false;
			// partial overlap: the whole fragment already appears in the spec text
			if (specText && specText.includes(key)) return false;
			seen.add(key);
			return true;
		});
		if (keep.length) kept.push(keep.join(' · '));
	}
	return kept.join(' ');
}

/** Product meta description — used by both the prerender and the product page. */
export function productMetaDescription(product, detail) {
	const extra = summaryExtra(detail, product.spec);
	return fitDescription(
		[
			`${product.name} — ${product.spec || 'Precision machine component'}.`,
			extra ? `${extra}.` : '',
		],
		`product:${product.id}`,
	);
}

/** Category meta description — prerender and CategoryPage must share this. */
export function categoryMetaDescription(category) {
	return fitDescription(
		[
			category.seoDescription ||
				`Browse HYGOAL ${category.name.toLowerCase()} products manufactured in Ningbo, China. Stock sizes and OEM / ODM support with 48-hour quotation.`,
		],
		`category:${category.slug}`,
	);
}
