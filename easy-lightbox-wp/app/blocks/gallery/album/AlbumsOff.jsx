/**
 * An album block while the Albums module is switched off (`Modules\Albums`).
 *
 * Drawn in place of every album editor — an album in its own saved post, an Album
 * just inserted, and a placement of a saved album — because each of those would
 * otherwise offer to build or edit something the site has switched off. The page
 * renders nothing for visitors in its place (`Frontend\AlbumGate`), which is what
 * this says.
 *
 * Read-only on purpose: nothing stored is changed, so turning the module back on
 * brings the album back exactly as it was. Remove Block stays in core's own block
 * menu for anyone who wants it gone for good.
 *
 * The explanation is the placeholder's body, not its `instructions`: core hides
 * those on a block narrower than 480px, which on a phone left only the label.
 */
import { useBlockProps } from '@wordpress/block-editor';
import { Button, Placeholder, Spinner } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { AlbumMark } from '@shaped-gallery/icons';

/**
 * Settings → Modules, for someone who may change it there.
 *
 * `canImportAlbums` is the payload's `manage_options` read — the capability the
 * Modules grid itself requires — so the link is only offered to a user it opens
 * for.
 *
 * @return {string} URL, or '' when there is nothing this user can do there.
 */
function modulesLink() {
	const data = 'undefined' !== typeof window ? window.shaped_gallery_data : null;

	return data?.canImportAlbums && data?.modulesUrl ? String( data.modulesUrl ) : '';
}

/**
 * @return {JSX.Element} Placeholder.
 */
export default function AlbumsOff() {
	const blockProps = useBlockProps( { className: 'shaped-gallery-block-editor sp-shaped-album-editor' } );
	const link = modulesLink();

	return (
		<div { ...blockProps }>
			<Placeholder icon={ <AlbumMark size={ 24 } /> } label={ __( 'Albums are switched off', 'easy-lightbox-wp' ) }>
				<p className="sp-shaped-album-placement__note">
					{ __(
						'This album is hidden because the Albums module is off, so visitors see nothing in its place. Turn the module back on to show and edit it — nothing about the album was changed.',
						'easy-lightbox-wp'
					) }
				</p>
				{ /* Core's Button rather than a styled <a>: inside the canvas iframe the
				   theme's link colour beats a plain class and paints the label into the
				   button's own fill. */ }
				{ link && (
					<Button variant="primary" href={ link }>
						{ __( 'Manage modules', 'easy-lightbox-wp' ) }
					</Button>
				) }
			</Placeholder>
		</div>
	);
}

/**
 * A placement while albums are off and its post has not loaded yet: what it places
 * is not known, so neither the album's editor nor the switched-off notice is right.
 *
 * @return {JSX.Element} A quiet spinner in the block's own box.
 */
export function PlacementLoading() {
	const blockProps = useBlockProps( { className: 'shaped-gallery-block-editor sp-shaped-album-editor' } );

	return (
		<div { ...blockProps } aria-busy="true">
			<Spinner />
		</div>
	);
}
