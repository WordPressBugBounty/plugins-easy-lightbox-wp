/**
 * FooterBar — the dashboard's own footer: credit, social links.
 *
 * Rendered inside the SPA and paired with a rule that hides `#wpfooter` on this
 * screen, because the design is a bar with SVG social glyphs — more than
 * WordPress's two footer slots (`admin_footer_text` / `update_footer`) can express
 * without printing markup from PHP.
 *
 * A `footer` element rather than a `div`, but NOT `role="contentinfo"`: the WordPress
 * admin page already has one, and a second would make the landmark ambiguous. It sits
 * outside `<main>` so route changes never move focus into it.
 */
import { createInterpolateElement } from '@wordpress/element';
import {
	HeartIcon,
	LinkedInIcon,
	XIcon,
	WordPressIcon,
	FacebookIcon,
	YouTubeIcon,
} from '@shaped-gallery/icons';
import { useConfig } from '../ConfigContext';
import { legacyCredit } from '../utils/legacy-copy';

/**
 * `socials[].id` ⇒ glyph. An unknown id renders no icon rather than a broken one, so
 * a filtered-in network degrades to a text link.
 *
 * @type {Object}
 */
const SOCIAL_ICONS = {
	linkedin: LinkedInIcon,
	x: XIcon,
	wordpress: WordPressIcon,
	facebook: FacebookIcon,
	youtube: YouTubeIcon,
};

/**
 * @return {(JSX.Element|null)} Footer, or null when nothing is configured.
 */
export default function FooterBar() {
	const { footer } = useConfig();
	const socials = footer?.socials || [];
	// A pre-1.1.1 filter's three-piece credit (utils/legacy-copy.js), drawn as it was.
	const legacy = legacyCredit( footer );

	if ( ! footer?.credit && ! legacy && ! socials.length ) {
		return null;
	}

	return (
		<footer className="sp-shaped-gallery-dash__footer">
			<div className="sp-shaped-gallery-dash-footer">
				{ /*
				 * One translated sentence (DashboardConfig::footer()), so a translator can
				 * move the heart and the link; text stays text, and only these two tags
				 * become elements.
				 */ }
				{ legacy && (
					<p className="sp-shaped-gallery-dash-footer__credit">
						{ legacy.prefix }{ ' ' }
						<span className="sp-shaped-gallery-dash-footer__heart" aria-hidden="true">
							<HeartIcon />
						</span>{ ' ' }
						{ legacy.middle }{ ' ' }
						<a href={ footer.creditLinkUrl } target="_blank" rel="noreferrer">
							{ legacy.label }
						</a>
					</p>
				) }
				{ ! legacy && footer?.credit && (
					<p className="sp-shaped-gallery-dash-footer__credit">
						{ createInterpolateElement( footer.credit, {
							heart: (
								<span className="sp-shaped-gallery-dash-footer__heart" aria-hidden="true">
									<HeartIcon />
								</span>
							),
							// eslint-disable-next-line jsx-a11y/anchor-has-content -- the sentence fills it.
							link: <a href={ footer.creditLinkUrl } target="_blank" rel="noreferrer" />,
						} ) }
					</p>
				) }

				{ !! socials.length && (
					<div className="sp-shaped-gallery-dash-footer__social">
						<span className="sp-shaped-gallery-dash-footer__sociallabel">
							{ footer.socialLabel }
						</span>
						<ul className="sp-shaped-gallery-dash-footer__sociallist">
							{ socials.map( ( social ) => {
								const Icon = SOCIAL_ICONS[ social.id ];

								return (
									<li key={ social.id }>
										<a
											className="sp-shaped-gallery-dash-footer__sociallink"
											href={ social.url }
											target="_blank"
											rel="noreferrer"
											aria-label={ social.label }
										>
											{ Icon ? <Icon /> : social.label }
										</a>
									</li>
								);
							} ) }
						</ul>
					</div>
				) }
			</div>
		</footer>
	);
}
