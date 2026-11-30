import React from 'react';
import { Link } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { ArrowRight } from 'lucide-react';
import { CATEGORIES, IMAGES } from '@/data/site';
import { NOT_FOUND_CARDS, NOT_FOUND_COPY } from '@/data/notFound';

/**
 * In-app 404. GitHub Pages serves the static public/404.html for real missing
 * URLs; this one only shows when the router itself has no match. Both render
 * the same copy (src/data/notFound.js) and the same card list, and this page
 * must never set robots=index — no <Seo> here.
 */
export default function NotFoundPage() {
	const cards = NOT_FOUND_CARDS.map(({ slug, title }) => {
		const category = CATEGORIES.find((c) => c.slug === slug);
		return { slug, title, blurb: category?.blurb || '' };
	});

	return (
		<>
			<Helmet>
				<title>Page not found (404) | HYGOAL</title>
				<meta
					name="description"
					content="This page does not exist. Browse HYGOAL indexing plungers, leveling feet, cam levers and customized CNC components instead."
				/>
				<meta name="robots" content="noindex, follow" />
			</Helmet>

			<section className="relative overflow-hidden bg-navy">
				<div
					className="absolute inset-0 opacity-[0.06]"
					style={{
						backgroundImage:
							'repeating-linear-gradient(-45deg, #ffffff 0, #ffffff 1px, transparent 1px, transparent 14px)',
					}}
				/>
				<div className="relative mx-auto grid max-w-7xl items-center gap-10 px-6 py-11 md:py-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
					<div>
						<p className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.3em] text-white/70">
							<span className="h-[3px] w-10 bg-brand" />
							{NOT_FOUND_COPY.kicker}
						</p>
						<h1 className="mt-3.5 font-display text-[44px] font-extrabold uppercase leading-[0.92] tracking-tight text-white md:text-[72px]">
							{NOT_FOUND_COPY.title}
						</h1>
						<p className="mt-4 max-w-[600px] text-[17px] leading-[1.55] text-white/70">{NOT_FOUND_COPY.lead}</p>
						<div className="mt-[26px] flex flex-wrap gap-[14px]">
							<Link
								to="/products"
								className="inline-flex min-h-[48px] items-center gap-2 bg-brand px-8 text-sm font-semibold uppercase tracking-widest text-brand-foreground transition-all hover:bg-brand/90 active:scale-[0.98]"
							>
								{NOT_FOUND_COPY.primaryCta}
							</Link>
							<Link
								to="/catalogue"
								className="inline-flex min-h-[48px] items-center gap-2 border border-white/40 px-8 text-sm font-semibold uppercase tracking-widest text-white transition-all hover:bg-white/10 active:scale-[0.98]"
							>
								{NOT_FOUND_COPY.secondaryCta}
							</Link>
						</div>
					</div>
					<div className="hidden justify-end lg:flex" aria-hidden="true">
						<div className="w-full max-w-[300px] bg-white p-3.5 pb-2.5 shadow-2xl">
							<img src={IMAGES.plunger} alt="" className="block w-full" />
							<span className="mt-2.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
								Indexing plungers · 34 series
							</span>
						</div>
					</div>
				</div>
			</section>

			<section className="bg-white py-11 md:py-14">
				<div className="mx-auto max-w-7xl px-6">
					<h2 className="font-display text-[28px] font-extrabold uppercase tracking-tight text-foreground">
						{NOT_FOUND_COPY.cardsHeading}
					</h2>
					<div className="mt-[22px] grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
						{cards.map(({ slug, title, blurb }) => (
							<Link
								key={slug}
								to={`/${slug}`}
								className="group flex min-h-[176px] flex-col justify-between border border-border bg-white p-[22px] transition-all hover:border-brand hover:shadow-lg"
							>
								<div>
									<span className="font-display text-[20px] font-extrabold uppercase tracking-wide text-foreground transition-colors group-hover:text-brand">
										{title}
									</span>
									<p className="mt-1.5 text-sm leading-[1.5] text-muted-foreground">{blurb}</p>
								</div>
								<span className="mt-4 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">
									{NOT_FOUND_COPY.cardCta}
									<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" strokeWidth={2} />
								</span>
							</Link>
						))}
					</div>
					<p className="mt-[26px] text-[15px] text-muted-foreground">
						Or go back to the{' '}
						<Link to="/" className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4">
							homepage
						</Link>
						, read{' '}
						<Link to="/about" className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4">
							about HYGOAL
						</Link>
						, browse{' '}
						<Link to="/products" className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4">
							all 34 series
						</Link>{' '}
						or{' '}
						<Link to="/contact" className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4">
							contact us
						</Link>
						.
					</p>
				</div>
			</section>

			<section className="relative overflow-hidden bg-navy">
				<div
					className="absolute inset-0 opacity-[0.06]"
					style={{
						backgroundImage:
							'repeating-linear-gradient(-45deg, #ffffff 0, #ffffff 1px, transparent 1px, transparent 14px)',
					}}
				/>
				<div className="relative mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-6 py-[52px] md:flex-row md:items-center">
					<div>
						<h2 className="font-display text-[28px] font-extrabold uppercase leading-[0.95] tracking-tight text-white md:text-[40px]">
							Need a custom part or a bulk quotation?
						</h2>
						<p className="mt-2.5 max-w-[520px] text-base leading-relaxed text-white/70">
							Send us your drawing or part number — our engineers reply with a firm quotation
							within 48 hours.
						</p>
					</div>
					<Link
						to="/contact"
						className="inline-flex min-h-[48px] shrink-0 items-center bg-brand px-8 text-sm font-semibold uppercase tracking-widest text-brand-foreground transition-all hover:bg-brand/90 active:scale-[0.98]"
					>
						Get a Quote
					</Link>
				</div>
			</section>
		</>
	);
}
