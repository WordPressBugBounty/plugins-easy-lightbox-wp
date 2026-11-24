/**
 * The album as the page will show it: the gallery block's own preview, fed cover
 * items built from the album's references and each gallery's current state.
 *
 * A gallery a visitor will not see stays in the editor preview, labelled with why,
 * so the author can find and fix it; the front end drops it.
 *
 * Drawn from the capability map's answer (`clampAttributes()`, §26), as the page is:
 * a Pro album's Metro shows as Grid and its covers flat, and every cover is its
 * gallery's first photo — the custom cover images Pro offers are not read here.
 *
 * When the galleries themselves didn't load, the covers still show, unlabelled
 * (`useAlbumGalleries` marks those rows unknown), under a notice with Retry — never
 * as "Deleted gallery", which they are not.
 */
import { Notice, Placeholder, Spinner } from '@wordpress/components';
import { useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { AlbumMark } from '@shaped-gallery/icons';
import GalleryPreview from '../GalleryPreview';
import { previewItems } from './entries';
import { clampAttributes } from '@shaped-gallery/components/pro/features';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes Album block attributes.
 * @param {Array}    props.entries    The album's entries.
 * @param {Object}   props.rows       Gallery id => REST row.
 * @param {boolean}  props.loading    Whether rows are loading.
 * @param {boolean}  [props.error]    Whether the rows failed to load.
 * @param {Function} [props.onRetry]  Load the rows again.
 * @param {Function} [props.onAdd]    Open Add Galleries (omitted: no button).
 * @param {Object}   [props.tiles]    `useAlbumTiles()`: makes the covers selectable.
 * @return {JSX.Element} Canvas.
 */
export default function AlbumCanvas( { attributes, entries, rows, loading, error = false, onRetry, onAdd, tiles } ) {
	const items = useMemo( () => previewItems( entries, rows ), [ entries, rows ] );
	const shown = useMemo( () => clampAttributes( attributes ), [ attributes ] );

	if ( ! entries.length ) {
		return (
			<Placeholder
				icon={ <AlbumMark size={ 24 } /> }
				label={ __( 'Album', 'easy-lightbox-wp' ) }
				instructions={ __( 'Add saved galleries. Each one shows as a cover that opens the gallery on the same page.', 'easy-lightbox-wp' ) }
			>
				{ onAdd && (
					<button type="button" className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary" onClick={ onAdd }>
						{ __( 'Add Galleries', 'easy-lightbox-wp' ) }
					</button>
				) }
			</Placeholder>
		);
	}

	if ( loading && ! Object.keys( rows ).length ) {
		return (
			<div className="sp-shaped-album-loading">
				<Spinner />
			</div>
		);
	}

	return (
		<>
			{ error && (
				<Notice
					className="sp-shaped-album-notice"
					status="warning"
					isDismissible={ false }
					actions={ onRetry ? [ { label: __( 'Retry', 'easy-lightbox-wp' ), onClick: onRetry } ] : [] }
				>
					{ __( 'This album’s galleries couldn’t be loaded, so their covers, titles and status may be missing here. The album itself is unchanged.', 'easy-lightbox-wp' ) }
				</Notice>
			) }
			{ /* The covers themselves are the keyboard targets; this only hears clicks
			     between them, which go back to the album's own tools. */ }
			{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
			<div className="sp-shaped-album-canvas" onClick={ tiles?.onCanvasClick }>
				<GalleryPreview attributes={ { ...shown, items } } tileChrome={ tiles?.tileChrome } />
			</div>
		</>
	);
}
