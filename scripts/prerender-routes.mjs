/**
 * Post-build route prerender for GitHub Pages.
 * Copies the Vite-built index.html into each SPA path as path/index.html
 * and injects per-route <title>, description, canonical, og tags,
 * JSON-LD, and a crawlable HTML body inside #root (h1 + main copy).
 *
 * Body injection is safe with ReactDOM.createRoot (not hydrateRoot):
 * the client wipe-replaces #root on boot while crawlers still see text.
 * The injected block is wrapped in <div id="seo-prerender" hidden> so it never
 * flashes unstyled text before React mounts; crawlers still parse the text.
 *
 * Usage (after vite build):
 *   node scripts/prerender-routes.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OG_STATIC, ogCategory, ogProduct, OG_WIDTH, OG_HEIGHT } from '../apps/web/src/data/og.js';
import {
	categoryMetaDescription,
	cleanText,
	productMetaDescription,
	summaryExtra,
} from '../apps/web/src/data/description.js';
import { NOT_FOUND_CARDS, NOT_FOUND_COPY } from '../apps/web/src/data/notFound.js';
import { DRAWING_LINE, MATCH_LINE } from '../apps/web/src/data/copy.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist', 'apps', 'web');
const SITE_URL = 'https://www.hygoal.com';
/** Core-page social image: PNG (not SVG) so crawlers/share cards accept it. */
const DEFAULT_OG_IMAGE = `${SITE_URL}/images/1698647051683fb62bd92b8dd7ed94e44ded91fdc23be.png`;

const products = JSON.parse(
	readFileSync(join(root, 'apps', 'web', 'src', 'content', 'products.json'), 'utf8'),
).products;

const categories = JSON.parse(
	readFileSync(join(root, 'apps', 'web', 'src', 'content', 'categories.json'), 'utf8'),
).categories;

const productDetails = JSON.parse(
	readFileSync(join(root, 'apps', 'web', 'src', 'content', 'productDetails.json'), 'utf8'),
).details;

const siteContent = JSON.parse(
	readFileSync(join(root, 'apps', 'web', 'src', 'content', 'site.json'), 'utf8'),
);

/**
 * Above-the-fold image of the homepage hero. Preloading it starts the download
 * at HTML-parse time instead of after the JS bundle mounts, which is when the
 * browser would otherwise discover the <img> (LCP was ~3.2s on Slow 4G).
 * Only the homepage gets it: PageHero on every other route has no image.
 */
const HOME_HERO_IMAGE = siteContent?.images?.banner1 || '';

const COMPANY = siteContent.company || {};
const CONTACT_PHONE = COMPANY.phone || '+86 574 8806 0075';
const CONTACT_ADDRESS = COMPANY.address || 'Ningbo, Zhejiang, China';
const CONTACT_HOURS = COMPANY.hours || 'Mon-Sat, 8:30-18:00 (GMT+8)';
// Never write the full mailbox in plain text: the site keeps it split
// (emailUser + emailDomain) so scrapers cannot regex it out of the HTML.
const CONTACT_EMAIL = `${COMPANY.emailUser || 'info'} [at] ${COMPANY.emailDomain || 'hygoal.com'}`;

const dimensionUnits = JSON.parse(
	readFileSync(join(root, 'apps', 'web', 'src', 'content', 'dimensionUnits.json'), 'utf8'),
);
const UNIT_INCH = new Set(dimensionUnits.inch || []);
const UNIT_MM = new Set(dimensionUnits.mm || []);
const UNIT_MIXED = dimensionUnits.mixed || {};
const UNIT_NONE = new Set(dimensionUnits.none || []);
const THREAD_NOTE = dimensionUnits.threadNote || {};

const detailsById = new Map(productDetails.map((d) => [d.id, d]));
const categoryNames = new Map(categories.map((c) => [c.slug, c.name]));

// Homepage description: kept <= 160 chars so Google does not truncate it.
// Must stay identical to apps/web/index.html + HomePage.jsx.
const DEFAULT_DESC =
	'HYGOAL manufactures indexing plungers, leveling feet, cam levers and custom CNC parts in Ningbo, China — factory-direct, exported to 40+ countries.';

function escapeHtml(s) {
	return String(s)
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function absoluteImage(pathOrUrl) {
	if (!pathOrUrl) return DEFAULT_OG_IMAGE;
	if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
	return SITE_URL + (pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`);
}

/** Unit caption for a series. Units come from dimensionUnits.json only — never inferred from cells. */
function dimensionCaption(id) {
	const note = THREAD_NOTE[id];
	const withNote = (base) => (note ? `${base}; ${note}` : base);
	if (UNIT_INCH.has(id)) return withNote('Dimensions in inch');
	if (UNIT_MM.has(id)) return withNote('Dimensions in mm');
	if (UNIT_MIXED[id]) return UNIT_MIXED[id];
	if (UNIT_NONE.has(id)) return '';
	return 'Column codes correspond to the drawing below.';
}

function cellText(cell) {
	if (cell == null) return '';
	if (typeof cell === 'string') return cell;
	return cell.text == null ? '' : String(cell.text);
}

/** Normalise the load column label (data has LBF / lbf / lbs). */
function normaliseHeaderLabel(text) {
	return String(text).replace(/Load \((?:LBF|lbf|lbs|Lbs|lbs\.)\)/, 'Load (lbf)');
}

function renderSpecTable(detail) {
	const t = detail?.table;
	if (!t || !Array.isArray(t.headers) || !Array.isArray(t.rows)) return '';
	const caption = dimensionCaption(detail.id);
	const head = t.headers
		.map((h) => {
			if (h == null) return '';
			const text = escapeHtml(normaliseHeaderLabel(cellText(h)));
			const colspan = typeof h === 'object' && h.colspan > 1 ? ` colspan="${h.colspan}"` : '';
			const rowspan = typeof h === 'object' && h.rowspan > 1 ? ` rowspan="${h.rowspan}"` : '';
			return `<th${colspan}${rowspan}>${text}</th>`;
		})
		.join('');
	const body = t.rows
		.map((row) => {
			const cells = row
				.map((c) => {
					if (c === null || c === undefined) return '';
					const text = escapeHtml(cellText(c));
					const colspan = typeof c === 'object' && c.colspan > 1 ? ` colspan="${c.colspan}"` : '';
					const rowspan = typeof c === 'object' && c.rowspan > 1 ? ` rowspan="${c.rowspan}"` : '';
					return `<td${colspan}${rowspan}>${text}</td>`;
				})
				.join('');
			return `<tr>${cells}</tr>`;
		})
		.join('');
	const captionHtml = caption ? `<caption>${escapeHtml(caption)}</caption>` : '';
	return `<table>${captionHtml}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function renderNotes(detail) {
	const notes = detail?.notes || {};
	const items = [...(notes.left || []), ...(notes.right || [])].filter(Boolean);
	if (!items.length) return '';
	return `<ul>${items.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`;
}

function renderFigures(product, detail, altBase) {
	const gallery = (detail?.gallery || []).filter(Boolean);
	if (!gallery.length) return '';
	const figures = gallery
		.map((src, i) => {
			const alt = i === 0 ? altBase : `${altBase} dimension drawing`;
			return `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" />`;
		})
		.join('\n					');
	return `<figure>${figures}</figure>`;
}

const routes = [
	{
		path: '/',
		image: OG_STATIC.home,
		title: 'HYGOAL | Indexing Plunger, Leveling Feet & Cam Lever Manufacturer',
		description: DEFAULT_DESC,
		bodyHtml: `
			<main>
				<h1>Indexing Plungers, Leveling Feet &amp; Cam Levers</h1>
				<p>${escapeHtml(DEFAULT_DESC)}</p>
				<p>Indexing plungers, leveling feet, cam levers and custom CNC-machined parts, manufactured in-house since 2009 and exported to 40+ countries.</p>
				<ul>
					<li><a href="/indexing-plunger/">Indexing Plungers</a></li>
					<li><a href="/levelling-feet/">Leveling Feet</a></li>
					<li><a href="/cam-lever/">Cam Levers</a></li>
					<li><a href="/customized-service/">Customized CNC Service</a></li>
					<li><a href="/products/">All Products</a></li>
					<li><a href="/about/">About HYGOAL</a></li>
					<li><a href="/contact/">Contact / Request a Quotation</a></li>
					<li><a href="/catalogue/">Product Catalogue 2026 (PDF)</a></li>
				</ul>
			</main>`,
	},
	{
		path: '/about',
		image: OG_STATIC.about,
		title: 'Why Choose HYGOAL | Precision Components Manufacturer in Ningbo, China',
		description:
			'Why choose HYGOAL — precision craftsmanship, cost-effective factory pricing, and customized industrial components from Ningbo, China.',
		bodyHtml: `
			<main>
				<h1>Why Choose HYGOAL</h1>
				<p>Precision craftsmanship, factory-direct pricing and customized industrial components from Ningbo, China.</p>
				<p>HYGOAL has manufactured indexing plungers, leveling feet and cam levers since 2009, with OEM / ODM machining to drawing or sample and export to 40+ countries.</p>
				<p><a href="/products/">Browse products</a> · <a href="/contact/">Request a quotation</a></p>
			</main>`,
	},
	{
		path: '/products',
		image: OG_STATIC.products,
		title: 'Products | Indexing Plungers, Leveling Feet, Cam Levers — HYGOAL',
		description:
			'Browse HYGOAL standard machine components: indexing plungers, leveling feet, cam levers and related industrial accessories.',
		bodyHtml: `
			<main>
				<h1>HYGOAL Products</h1>
				<p>Standard machine components manufactured in Ningbo, China: indexing plungers, leveling feet and cam levers, plus custom CNC machining to drawing.</p>
				<ul>
					<li><a href="/indexing-plunger/">Indexing Plunger</a></li>
					<li><a href="/levelling-feet/">Leveling Feet</a></li>
					<li><a href="/cam-lever/">Cam Lever</a></li>
					<li><a href="/customized-service/">Customized Service</a></li>
				</ul>
				<p><a href="/catalogue/">Catalogue (PDF)</a> · <a href="/contact/">Request a quotation</a></p>
			</main>`,
	},
	{
		path: '/contact',
		image: OG_STATIC.contact,
		title: 'Contact HYGOAL | Request a Quotation Within 48 Hours',
		description:
			'Contact HYGOAL Precision Components in Ningbo for quotations on indexing plungers, leveling feet, cam levers and custom CNC parts.',
		bodyHtml: `
			<main>
				<h1>Contact HYGOAL</h1>
				<p>Quotations for indexing plungers, leveling feet, cam levers and custom CNC parts — engineers reply within 48 hours, Monday to Saturday.</p>
				<p>Tell us the part number, drawing or quantity you need and we will quote to your destination port.</p>
				<p>${escapeHtml(MATCH_LINE)} ${escapeHtml(DRAWING_LINE)}</p>
				<p>Telephone: <a href="tel:${CONTACT_PHONE.replace(/[^+\d]/g, '')}">${escapeHtml(CONTACT_PHONE)}</a><br />
				Email: ${escapeHtml(CONTACT_EMAIL)}<br />
				Address: HYGOAL Precision Components, ${escapeHtml(CONTACT_ADDRESS)}<br />
				Office hours: ${escapeHtml(CONTACT_HOURS)}</p>
				<p><a href="/products/">View products</a> · <a href="/catalogue/">Catalogue (PDF)</a></p>
			</main>`,
	},
	{
		path: '/catalogue',
		image: OG_STATIC.catalogue,
		title: 'Product Catalogue 2026 (PDF) | HYGOAL',
		description:
			'Download the HYGOAL product catalogue (PDF): 34 series of indexing plungers, leveling mounts and cam levers with full size tables in metric and inch.',
		bodyHtml: `
			<main>
				<h1>HYGOAL Product Catalogue 2026</h1>
				<p>40 pages covering 34 series of indexing plungers, leveling mounts and cam levers, with full size tables in metric and inch, materials and options per series, and our custom machining service.</p>
				<ul>
					<li><a href="/indexing-plunger/">Indexing plungers</a></li>
					<li><a href="/levelling-feet/">Leveling mounts</a></li>
					<li><a href="/cam-lever/">Cam levers</a></li>
					<li><a href="/customized-service/">Custom machined parts</a></li>
				</ul>
				<p><a href="/catalogue/HYGOAL-Catalogue-2026.pdf">Download the catalogue (PDF, 2 MB)</a> · <a href="/products/">All products</a> · <a href="/contact/">Request a quotation</a></p>
			</main>`,
	},
	...categories.map((c) => {
		const catProducts = products.filter((p) => p.category === c.slug);
		const description = categoryMetaDescription(c);
		const h1 = c.heroTitle || c.name;
		const list = catProducts
			.map(
				(p) =>
					`<li><a href="/products/${p.id}/">${escapeHtml(p.name)}</a> — ${escapeHtml(p.spec || '')}</li>`,
			)
			.join('\n');
		return {
			path: `/${c.slug}`,
			image: ogCategory(c.slug),
			title: c.seoTitle || `${c.name} Manufacturer | HYGOAL`,
			description,
			category: c,
			products: catProducts,
			bodyHtml: `
			<main>
				<h1>${escapeHtml(h1)}</h1>
				<p>${escapeHtml(c.heroDescription || c.blurb || description)}</p>
				<p>${escapeHtml(MATCH_LINE)}</p>
				<ul>
					${list}
				</ul>
				<p><a href="/catalogue/">Catalogue (PDF)</a> · <a href="/products/">All products</a> · <a href="/contact/">Request a quotation</a></p>
			</main>`,
		};
	}),
	...products.map((p) => {
	const description = productMetaDescription(p, detailsById.get(p.id));
	const detail = detailsById.get(p.id);
	const extra = summaryExtra(detail, p.spec);
	const categoryName = categoryNames.get(p.category) || p.category;
	const tableHtml = renderSpecTable(detail);
	const notesHtml = renderNotes(detail);
	const figuresHtml = renderFigures(p, detail, p.name);
	return {
		path: `/products/${p.id}`,
		image: ogProduct(p.id),
		title: `${p.name} — HYGOAL`,
		description,
		product: p,
		bodyHtml: `
		<main>
			<article>
				<h1>${escapeHtml(p.name)}</h1>
				<p>${escapeHtml(cleanText(p.spec || ''))}${extra ? `. ${escapeHtml(extra)}` : ''}.</p>
				<p>Category: <a href="/${escapeHtml(p.category)}/">${escapeHtml(categoryName)}</a> · SKU: ${escapeHtml(p.id)}</p>
				${tableHtml}
				${notesHtml}
				${figuresHtml}
				<p>${escapeHtml(MATCH_LINE)} ${escapeHtml(DRAWING_LINE)}</p>
				<p><a href="/catalogue/">Catalogue (PDF)</a> · <a href="/products/">All products</a> · <a href="/contact/">Request a quotation</a></p>
			</article>
		</main>`,
	};
	}),
];

function injectHead(html, route) {
	const pathWithSlash = route.path === '/' ? '/' : route.path.endsWith('/') ? route.path : route.path + '/';
	const canonical = SITE_URL + pathWithSlash;
	const title = escapeHtml(route.title);
	const description = escapeHtml(route.description);
	const image = route.image
		? absoluteImage(route.image)
		: route.product?.image
		? absoluteImage(route.product.image)
		: route.category?.image
			? absoluteImage(route.category.image)
			: DEFAULT_OG_IMAGE;

	let out = html;
	out = out.replace(
		/<title[^>]*>[^<]*<\/title>/i,
		`<title data-react-helmet="true">${title}</title>`,
	);
	if (/<meta\s+name="description"[^>]*>/i.test(out)) {
		out = out.replace(
			/<meta\s+name="description"[^>]*>/i,
			`<meta name="description" data-react-helmet="true" content="${description}" />`,
		);
	} else {
		out = out.replace(
			/<\/title>/i,
			`</title>\n\t\t<meta name="description" data-react-helmet="true" content="${description}" />`,
		);
	}

	if (/<meta\s+name="robots"[^>]*>/i.test(out)) {
		out = out.replace(
			/<meta\s+name="robots"[^>]*>/i,
			`<meta name="robots" data-react-helmet="true" content="index, follow" />`,
		);
	} else {
		out = out.replace(
			/<\/title>/i,
			`</title>\n\t\t<meta name="robots" data-react-helmet="true" content="index, follow" />`,
		);
	}

	const heroPreload =
		route.path === '/' && HOME_HERO_IMAGE
			? `		<link rel="preload" as="image" href="${escapeHtml(HOME_HERO_IMAGE)}" fetchpriority="high" />\n`
			: '';

	const headExtras = `
${heroPreload}		<link rel="canonical" data-react-helmet="true" href="${canonical}" />
		<meta property="og:url" data-react-helmet="true" content="${canonical}" />
		<meta property="og:type" data-react-helmet="true" content="${route.product ? 'product' : 'website'}" />
		<meta property="og:site_name" data-react-helmet="true" content="HYGOAL" />
		<meta property="og:title" data-react-helmet="true" content="${title}" />
		<meta property="og:description" data-react-helmet="true" content="${description}" />
		<meta property="og:image" data-react-helmet="true" content="${escapeHtml(image)}" />
		<meta property="og:image:width" data-react-helmet="true" content="${OG_WIDTH}" />
		<meta property="og:image:height" data-react-helmet="true" content="${OG_HEIGHT}" />
		<meta property="og:image:type" data-react-helmet="true" content="image/jpeg" />
		<meta name="twitter:card" data-react-helmet="true" content="summary_large_image" />
		<meta name="twitter:title" data-react-helmet="true" content="${title}" />
		<meta name="twitter:description" data-react-helmet="true" content="${description}" />
		<meta name="twitter:image" data-react-helmet="true" content="${escapeHtml(image)}" />
`;

	// Drop any previous prerender markers to keep rebuilds idempotent.
	// Remove shell/home SEO tags so each route owns a single canonical + social set.
	out = out.replace(/\n?\t\t<!-- hygoal-prerender-start -->[\s\S]*?<!-- hygoal-prerender-end -->\n?/g, '\n');
	out = out.replace(/\s*<link\s+rel="canonical"[^>]*>/gi, '');
	out = out.replace(/\s*<meta\s+property="og:[^"]+"[^>]*>/gi, '');
	out = out.replace(/\s*<meta\s+name="twitter:[^"]+"[^>]*>/gi, '');

	let jsonLd = '';
	if (route.product) {
		// No offers block: HYGOAL does not publish prices (quote-only B2B), and an
		// Offer without `price` is flagged by Google as a missing required field.
		const productLd = {
			'@context': 'https://schema.org',
			'@type': 'Product',
			name: route.product.name,
			description: route.description,
			sku: route.product.id,
			brand: { '@type': 'Brand', name: 'HYGOAL' },
			url: canonical,
			image: image,
		};
		const breadcrumbLd = {
			'@context': 'https://schema.org',
			'@type': 'BreadcrumbList',
			itemListElement: [
				{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
				{ '@type': 'ListItem', position: 2, name: 'Products', item: `${SITE_URL}/products/` },
				{ '@type': 'ListItem', position: 3, name: route.product.name, item: canonical },
			],
		};
		jsonLd = `
		<script type="application/ld+json">${JSON.stringify(productLd)}</script>
		<script type="application/ld+json">${JSON.stringify(breadcrumbLd)}</script>`;
	} else if (route.category) {
		const collectionLd = {
			'@context': 'https://schema.org',
			'@type': 'CollectionPage',
			name: route.title,
			description: route.description,
			url: canonical,
			isPartOf: { '@type': 'WebSite', name: 'HYGOAL', url: `${SITE_URL}/` },
			mainEntity: {
				'@type': 'ItemList',
				itemListElement: (route.products || []).map((p, i) => ({
					'@type': 'ListItem',
					position: i + 1,
					url: `${SITE_URL}/products/${p.id}/`,
					name: p.name,
				})),
			},
		};
		const breadcrumbLd = {
			'@context': 'https://schema.org',
			'@type': 'BreadcrumbList',
			itemListElement: [
				{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
				{ '@type': 'ListItem', position: 2, name: 'Products', item: `${SITE_URL}/products/` },
				{ '@type': 'ListItem', position: 3, name: route.category.name, item: canonical },
			],
		};
		jsonLd = `
		<script type="application/ld+json">${JSON.stringify(collectionLd)}</script>
		<script type="application/ld+json">${JSON.stringify(breadcrumbLd)}</script>`;
	}

	const block = `\t\t<!-- hygoal-prerender-start -->${headExtras}${jsonLd}\n\t\t<!-- hygoal-prerender-end -->\n`;
	out = out.replace(/<\/head>/i, `${block}</head>`);
	return out;
}

/**
 * Crawlable body. Wrapped in a hidden wrapper so it never paints before React
 * boots (no flash of unstyled text); crawlers still read the text content.
 */
function injectBody(html, route) {
	const inner = (route.bodyHtml || '').trim();
	if (!inner) return html;
	// Drop a block left by an earlier prerender run so re-running prerender on an
	// already-prerendered dist cannot keep the previous #root content.
	html = html.replace(/\s*<div id="seo-prerender" hidden>[\s\S]*?<\/div>/i, '');
	const wrapped = `<div id="seo-prerender" hidden>\n${inner}\n		</div>`;
	if (/<div id="root"><\/div>/i.test(html)) {
		return html.replace(/<div id="root"><\/div>/i, `<div id="root">\n			${wrapped}\n		</div>`);
	}
	return html.replace(/<div id="root">[\s\S]*?<\/div>/i, `<div id="root">\n${wrapped}\n		</div>`);
}

function destFor(routePath) {
	if (routePath === '/') return join(distDir, 'index.html');
	const clean = routePath.replace(/^\//, '').replace(/\/$/, '');
	return join(distDir, clean, 'index.html');
}

if (!existsSync(join(distDir, 'index.html'))) {
	console.error(`Missing ${join(distDir, 'index.html')}. Run npm run build first.`);
	process.exit(1);
}

const baseHtml = readFileSync(join(distDir, 'index.html'), 'utf8');
let written = 0;
for (const route of routes) {
	let html = injectHead(baseHtml, route);
	html = injectBody(html, route);
	const dest = destFor(route.path);
	mkdirSync(dirname(dest), { recursive: true });
	writeFileSync(dest, html);
	written += 1;
}

console.log(`✓ Prerendered ${written} routes under ${distDir}`);

/*
 * Static 404: inject the product-family cards from the same list the React
 * NotFoundPage renders, so the GitHub-Pages 404 and the in-app 404 stay
 * identical. public/404.html ships a <!--404-cards--> placeholder instead of
 * hand-written cards for exactly this reason.
 */
const notFoundPath = join(distDir, '404.html');
if (existsSync(notFoundPath)) {
	const cardById = new Map(categories.map((c) => [c.slug, c]));
	const cards = NOT_FOUND_CARDS.map(({ slug, title }) => {
		const category = cardById.get(slug);
		if (!category) {
			console.warn(`[404] unknown category slug in NOT_FOUND_CARDS: ${slug}`);
			return '';
		}
		return `      <a class="card" href="/${escapeHtml(category.slug)}/">
        <div>
          <span class="name">${escapeHtml(title)}</span>
          <p>${escapeHtml(category.blurb || '')}</p>
        </div>
        <span class="more">${escapeHtml(NOT_FOUND_COPY.cardCta)} <svg class="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></span>
      </a>`;
	}).join('\n');

	const html = readFileSync(notFoundPath, 'utf8');
	if (!html.includes('<!--404-cards-->')) {
		console.warn('[404] card placeholder already filled or missing — skipped');
	} else {
		writeFileSync(notFoundPath, html.replace('<!--404-cards-->', cards));
	}
}
