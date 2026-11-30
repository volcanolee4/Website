// Card copy for the 404 page.
//
// Rendered twice: the React NotFoundPage maps this list, and
// scripts/prerender-routes.mjs injects the very same list into the static
// public/404.html (placeholder <!--404-cards-->). Keeping one list is the only
// way the two 404 pages cannot drift into "two different websites".
//
// Titles use the site's own category headings (plural, matching the category
// page H1), not the singular CMS names used in the footer's Products column.
// Descriptions come from categories.json `blurb`, so CMS edits reach both pages.

export const NOT_FOUND_CARDS = [
	{ slug: 'indexing-plunger', title: 'Indexing Plungers' },
	{ slug: 'levelling-feet', title: 'Leveling Feet' },
	{ slug: 'cam-lever', title: 'Cam Levers' },
	{ slug: 'customized-service', title: 'Customized CNC Service' },
];

export const NOT_FOUND_COPY = {
	kicker: 'Error 404',
	title: 'Page not found',
	lead:
		'The page you were looking for has moved or no longer exists. Nothing is lost — pick a product family below, or send us the part number and we will quote it within 48 hours.',
	primaryCta: 'All Products',
	secondaryCta: 'Catalogue (PDF, 2 MB)',
	cardCta: 'View range',
	cardsHeading: 'Browse by product family',
};
