/**
 * The lock badge over a locked tile's picture. The mirror of
 * `LayoutRenderer::lock_badge()`; styled by `.sp-shaped-gallery__lock` in style.scss.
 */
import { _x } from '@wordpress/i18n';
import { LOCK_PATH } from '@shaped-gallery/lib/locked';

/**
 * @return {JSX.Element} Badge.
 */
export default function LockBadge() {
	return (
		<span className="sp-shaped-gallery__lock">
			<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
				<path d={ LOCK_PATH } />
			</svg>
			<span className="sp-shaped-gallery__lock-text">
				{ _x( 'Protected', 'badge on a password-protected gallery', 'easy-lightbox-wp' ) }
			</span>
		</span>
	);
}
