/**
 * About Us — an intro card over a cross-sell grid.
 *
 * Entirely data-driven from the localized config, so a white-label build re-skins
 * it through `shaped_gallery_dashboard_config` without touching the bundle.
 *
 * The heading and each intro paragraph arrive as ONE translated sentence, with the
 * highlighted tail (`<mark>`) and the bold name (`<strong>`) inline as tags — not
 * split into runs, which fixed English word order into every language (§15).
 * createInterpolateElement() still lets React escape every part: text stays text,
 * and only the tags named here become elements — see DashboardConfig::about().
 */
import { __ } from '@wordpress/i18n';
import { createInterpolateElement } from '@wordpress/element';
import { useConfig } from '../../ConfigContext';
import { legacyHighlight, legacyParagraph } from '../../utils/legacy-copy';
import { ArrowUpRightIcon } from './icons';
import { RenoProductCategoryGlyph } from './plugin-logos';

const INTRO_ID = 'sp-shaped-gallery-dash-about-title';
const PLUGINS_ID = 'sp-shaped-gallery-dash-about-plugins-title';

/**
 * Marks that ship in the bundle, by plugin id.
 *
 * Only for a product whose mark the company's site does not publish as a standalone
 * icon; it takes precedence over the `logo` URL in the localized config. Every other
 * product carries a `logo` URL instead, and a product with neither renders no tile
 * at all rather than a placeholder — an initial in a coloured square looks like a
 * logo without being one.
 *
 * @type {Object<string,{Glyph: Function}>}
 */
const LOGOS = {
	woocategory: { Glyph: RenoProductCategoryGlyph },
};

/**
 * The mark to draw for a product, or null when it has none.
 *
 * @param {Object} plugin Localized plugin entry.
 * @return {?JSX.Element} Mark.
 */
function logoFor( plugin ) {
	const bundled = LOGOS[ plugin.id ];

	if ( bundled?.Glyph ) {
		const { Glyph } = bundled;
		return <Glyph />;
	}

	return plugin.logo ? <img src={ plugin.logo } alt="" width="48" height="48" loading="lazy" /> : null;
}

/**
 * @return {JSX.Element} Page.
 */
export default function AboutUs() {
	const { about } = useConfig();
	const plugins = about.plugins || [];
	const paragraphs = about.paragraphs || [];
	const image = about.image || {};

	return (
		<div className="sp-shaped-gallery-dash-page sp-shaped-gallery-about">
			<h1 className="sp-shaped-gallery-dash-sr">{ __( 'About Us', 'easy-lightbox-wp' ) }</h1>

			<section className="sp-shaped-gallery-about__intro" aria-labelledby={ INTRO_ID }>
				<div className="sp-shaped-gallery-about__text">
					<h2 className="sp-shaped-gallery-about__heading" id={ INTRO_ID }>
						{ legacyHighlight( about ) ? (
							<>
								{ about.heading }{ ' ' }
								<span className="sp-shaped-gallery-about__heading-mark">{ legacyHighlight( about ) }</span>
							</>
						) : (
							createInterpolateElement( String( about.heading || '' ), {
								mark: <span className="sp-shaped-gallery-about__heading-mark" />,
							} )
						) }
					</h2>

					{ paragraphs.map( ( paragraph, index ) => {
						// A pre-1.1.1 filter's `{ prefix, strong, rest }` (utils/legacy-copy.js);
						// anything that is neither that nor a sentence is skipped, never
						// printed as "[object Object]".
						const legacy = legacyParagraph( paragraph );
						if ( ! legacy && 'string' !== typeof paragraph ) {
							return null;
						}

						return (
							// eslint-disable-next-line react/no-array-index-key
							<p className="sp-shaped-gallery-about__para" key={ index }>
								{ legacy ? (
									<>
										{ legacy.prefix }
										<strong>{ legacy.strong }</strong>
										{ legacy.rest }
									</>
								) : (
									createInterpolateElement( paragraph, { strong: <strong /> } )
								) }
							</p>
						);
					} ) }

					<div className="sp-shaped-gallery-about__actions">
						{ about.primaryCta?.label && (
							<a
								className="sp-shaped-gallery-about__cta sp-shaped-gallery-about__cta--primary"
								href={ about.primaryCta.url }
							>
								{ about.primaryCta.label }
							</a>
						) }
						{ about.secondaryCta?.label && (
							<a
								className="sp-shaped-gallery-about__cta sp-shaped-gallery-about__cta--secondary"
								href={ about.secondaryCta.url }
								target="_blank"
								rel="noreferrer"
							>
								{ about.secondaryCta.label }
								<ArrowUpRightIcon />
							</a>
						) }
					</div>
				</div>

				{ image.url && (
					<figure className="sp-shaped-gallery-about__figure">
						<img
							className="sp-shaped-gallery-about__photo"
							src={ image.url }
							alt={ image.alt || '' }
							loading="lazy"
							decoding="async"
						/>
						{ image.caption && (
							<figcaption className="sp-shaped-gallery-about__caption">
								{ image.caption }
							</figcaption>
						) }
					</figure>
				) }
			</section>

			{ !! plugins.length && (
				<section
					className="sp-shaped-gallery-about__promo"
					aria-labelledby={ PLUGINS_ID }
				>
					<div className="sp-shaped-gallery-about__promo-head">
						<h2 className="sp-shaped-gallery-about__promo-title" id={ PLUGINS_ID }>
							{ about.pluginsTitle }
						</h2>
						{ about.pluginsSubtitle && (
							<p className="sp-shaped-gallery-about__promo-desc">
								{ about.pluginsSubtitle }
							</p>
						) }
					</div>

					<ul className="sp-shaped-gallery-about__grid">
						{ plugins.map( ( plugin ) => {
							const logo = logoFor( plugin );

							return (
								<li
									className="sp-shaped-gallery-about__plugin"
									key={ plugin.id || plugin.url }
								>
									<a
										className="sp-shaped-gallery-about__plugin-link"
										href={ plugin.url }
										target="_blank"
										rel="noreferrer"
									>
										{ logo && (
											<span className="sp-shaped-gallery-about__plugin-logo">
												{ logo }
											</span>
										) }
										<span className="sp-shaped-gallery-about__plugin-text">
											<span className="sp-shaped-gallery-about__plugin-name">
												{ plugin.name }
											</span>
											<span className="sp-shaped-gallery-about__plugin-desc">
												{ plugin.description }
											</span>
										</span>
										<span className="sp-shaped-gallery-about__plugin-go">
											<ArrowUpRightIcon />
										</span>
									</a>
								</li>
							);
						} ) }
					</ul>
				</section>
			) }
		</div>
	);
}
