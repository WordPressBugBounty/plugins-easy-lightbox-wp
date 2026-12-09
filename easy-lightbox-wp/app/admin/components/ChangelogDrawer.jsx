/**
 * ChangelogDrawer — "What's new", opened from the header's version pill.
 *
 * The changelog is this plugin's WordPress.org one, read through
 * `shaped-gallery/v1/changelog` (`src/Admin/Changelog.php`) when the drawer first
 * opens — not on every dashboard load — and kept for the rest of the page's life.
 * The server runs it through `wp_kses_post()`, which is what makes printing it as
 * HTML here safe. When WordPress.org cannot be read, the drawer says so and links to
 * the public changelog page instead of sitting empty.
 *
 * Built on the shared `Modal` (focus trap, Escape, backdrop, focus return), laid
 * out as a panel down the right edge, as the sibling plugins show theirs. It slides
 * out the way it slid in: a close (×, Escape, backdrop) marks it `is-closing` and
 * only unmounts once that animation has run — unless the visitor asked for reduced
 * motion, which closes it at once.
 */
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { Modal } from '@shaped-gallery/components';
import ExternalLink from './ExternalLink';

const TITLE_ID = 'sp-shaped-gallery-changelog-title';

/**
 * How long the slide-out runs, in ms — `sp-shaped-gallery-changelog-out` in
 * _components.scss. The panel unmounts when it ends.
 *
 * @type {number}
 */
export const CLOSE_MS = 200;

/**
 * Whether the visitor asked for reduced motion.
 *
 * @return {boolean} True to skip the slide-out.
 */
function reducedMotion() {
	return !! window.matchMedia?.( '(prefers-reduced-motion: reduce)' )?.matches;
}

/**
 * One read per page load, shared by every open.
 *
 * @type {(Promise<Object>|null)}
 */
let request = null;

/**
 * The changelog, read once.
 *
 * A failed read is forgotten, so opening the drawer again tries again.
 *
 * @return {Promise<{html: string, url: string}>} Changelog.
 */
function readChangelog() {
	if ( ! request ) {
		request = apiFetch( { path: '/shaped-gallery/v1/changelog' } ).catch( ( error ) => {
			request = null;
			throw error;
		} );
	}
	return request;
}

/**
 * @param {Object}   props
 * @param {boolean}  props.opened  Whether the drawer is open.
 * @param {Function} props.onClose Closes it.
 * @return {(JSX.Element|null)} Drawer.
 */
export default function ChangelogDrawer( { opened, onClose } ) {
	const [ changelog, setChangelog ] = useState( null );
	const [ closing, setClosing ] = useState( false );
	const timer = useRef( null );

	// A fresh open never starts half-closed, and an unmount mid-slide leaves no timer.
	useEffect( () => {
		if ( opened ) {
			setClosing( false );
		}
	}, [ opened ] );
	useEffect( () => () => clearTimeout( timer.current ), [] );

	const requestClose = useCallback( () => {
		if ( closing ) {
			return;
		}
		if ( reducedMotion() ) {
			onClose();
			return;
		}
		setClosing( true );
		timer.current = setTimeout( () => {
			setClosing( false );
			onClose();
		}, CLOSE_MS );
	}, [ closing, onClose ] );

	useEffect( () => {
		if ( ! opened || changelog?.html ) {
			return undefined;
		}

		let live = true;
		readChangelog()
			.then( ( response ) => {
				if ( live ) {
					setChangelog( {
						html: 'string' === typeof response?.html ? response.html : '',
						url: response?.url || '',
					} );
				}
			} )
			.catch( () => {
				if ( live ) {
					setChangelog( { html: '', url: '' } );
				}
			} );

		return () => {
			live = false;
		};
	}, [ opened, changelog?.html ] );

	return (
		<Modal
			opened={ opened }
			onClose={ requestClose }
			className={ `sp-shaped-gallery-changelog${ closing ? ' is-closing' : '' }` }
			labelledBy={ TITLE_ID }
		>
			<div className="sp-shaped-gallery-changelog__head">
				<h2 id={ TITLE_ID } className="sp-shaped-gallery-changelog__title">
					{ __( 'Latest Updates', 'easy-lightbox-wp' ) }
				</h2>
			</div>

			<div className="sp-shaped-gallery-changelog__body" aria-busy={ ! changelog }>
				{ ! changelog && (
					<p className="sp-shaped-gallery-changelog__status">
						{ __( 'Loading the changelog…', 'easy-lightbox-wp' ) }
					</p>
				) }

				{ changelog?.html && (
					<div
						className="sp-shaped-gallery-changelog__entries"
						// Sanitized with wp_kses_post() by the server; see the doc-block.
						dangerouslySetInnerHTML={ { __html: changelog.html } }
					/>
				) }

				{ changelog && ! changelog.html && (
					<p className="sp-shaped-gallery-changelog__status">
						{ __( 'The changelog could not be loaded right now.', 'easy-lightbox-wp' ) }{ ' ' }
						<ExternalLink href={ changelog.url || 'https://wordpress.org/plugins/easy-lightbox-wp/#developers' }>
							{ __( 'Read it on WordPress.org', 'easy-lightbox-wp' ) }
						</ExternalLink>
					</p>
				) }
			</div>
		</Modal>
	);
}
