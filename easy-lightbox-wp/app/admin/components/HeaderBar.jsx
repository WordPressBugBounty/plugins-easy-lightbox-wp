/**
 * HeaderBar — the full-bleed dashboard chrome: brand, version, nav, help menu.
 *
 * The brand is not a heading: each route owns the page's single `h1`, so the
 * screen name changes with the route instead of every route claiming
 * "ShapedGallery". The version pill reads "v1.2.0" and is a button: it opens the
 * changelog drawer.
 */
import { __, _x, sprintf } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
import { ShapedGalleryDashboardLogoIcon } from '@shaped-gallery/icons';
import { useConfig } from '../ConfigContext';
import { resolveTabs } from '../routes';
import TabNav from './TabNav';
import HelpCenter from './HelpCenter';
import ChangelogDrawer from './ChangelogDrawer';

/**
 * @param {Object}   props
 * @param {string}   props.route      Active route key.
 * @param {Function} props.onNavigate Route change handler.
 * @return {JSX.Element} Header.
 */
export default function HeaderBar( { route, onNavigate } ) {
	const config = useConfig();
	const tabs = resolveTabs( config );
	const brand = config.brand || __( 'ShapedGallery', 'easy-lightbox-wp' );
	const [ changelogOpen, setChangelogOpen ] = useState( false );

	return (
		<header className="sp-shaped-gallery-dash__header">
			<div className="sp-shaped-gallery-dash__header-inner">
				<div className="sp-shaped-gallery-dash__brand">
					<span className="sp-shaped-gallery-dash__logo" role="img" aria-label={ brand }>
						<ShapedGalleryDashboardLogoIcon />
					</span>

					{ config.version && (
						<button
							type="button"
							className="sp-shaped-gallery-dash__version"
							aria-haspopup="dialog"
							onClick={ () => setChangelogOpen( true ) }
						>
							<span aria-hidden="true">
								{ sprintf(
									/* translators: %s: plugin version number, shown in the header pill as e.g. "v1.2.0". */
									_x( 'v%s', 'short version label', 'easy-lightbox-wp' ),
									config.version
								) }
							</span>
							<span className="sp-shaped-gallery-dash-sr">
								{ sprintf(
									/* translators: %s: plugin version number. */
									__( 'Version %s — see what’s new', 'easy-lightbox-wp' ),
									config.version
								) }
							</span>
						</button>
					) }
				</div>

				<TabNav items={ tabs } activeRoute={ route } onNavigate={ onNavigate } />

				<div className="sp-shaped-gallery-dash__header-end">
					<HelpCenter helpCenter={ config.helpCenter } />
				</div>
			</div>

			<ChangelogDrawer opened={ changelogOpen } onClose={ () => setChangelogOpen( false ) } />
		</header>
	);
}
