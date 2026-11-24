/**
 * The custom Media Library browser: fetches normalized MediaItem[] from
 * `GET /shaped-gallery/v1/media` (provider/type/month/search), renders the
 * selectable card grid, and paginates client-stop (load until a page returns
 * fewer than per_page). Replaces the native wp.media frame for browsing.
 *
 * A page that is loading draws as placeholder tiles in the grid itself — the
 * tiles' own size and name strip, a light sweeping across them — rather than a
 * spinner under it: a fresh query opens on a row of them, and Load more adds a
 * row after the tiles already shown, where the page will land. They are hidden
 * from assistive tech; the live region says the grid is loading.
 */
import { __, sprintf, _n } from '@wordpress/i18n';
import MediaCard from './MediaCard';
import useMediaLibrary from './useMediaLibrary';
import { isSelected, resolveSelection } from './selection';

/*
 * Placeholders while a page loads: one row, not a page. How many items the answer
 * holds is unknown until it arrives, and a guess past one row over-promises on a
 * small library — a Videos tab of four opened on twenty-four tiles. A seen query
 * never shows them at all: the module cache paints it at once.
 *
 * - A fresh query: the grid holds nothing else, so CSS clips them to the columns
 *   that fit (`is-loading`). Enough for the widest row, then: the block's media
 *   window fits seven, New Gallery six, a wide screen more, and each shows a full
 *   row with nothing spilling onto a second.
 * - Load more: they follow the tiles already shown and cannot be clipped without
 *   hiding those, so one row at the usual six columns.
 */
const SKELETONS_FIRST = 12;
const SKELETONS_MORE = 6;

/**
 * Placeholder tiles, inert: no role, no focus, no pointer.
 *
 * @param {Object} props
 * @param {number} props.count How many.
 * @return {Array<JSX.Element>} Tiles.
 */
function SkeletonTiles( { count } ) {
	return Array.from( { length: count }, ( _, index ) => (
		<div key={ `skeleton-${ index }` } className="sp-shaped-gallery-mediacard is-skeleton" aria-hidden="true">
			<span className="sp-shaped-gallery-mediacard__name" />
		</div>
	) );
}

/**
 * @param {Object}           props
 * @param {Object}           props.source            Active source ({ provider, type }).
 * @param {string}           props.month             Month bucket filter.
 * @param {string}           props.search            Debounced search text.
 * @param {Array}            props.selected          Current selection (MediaItem[]).
 * @param {?(number|string)} props.anchorId          Range-select anchor id (or null).
 * @param {Function}         props.onSelectionChange Persist ( nextSelected, nextAnchorId ).
 * @param {number}           props.activeId          Item id shown in the details panel.
 * @param {Function}         props.onActivate        Set the details item.
 * @return {JSX.Element} Browser.
 */
export default function MediaLibraryBrowser( {
	source,
	month,
	search,
	selected,
	anchorId,
	onSelectionChange,
	activeId,
	onActivate,
} ) {
	// Browse results are cached at module scope (survive modal unmount/remount) and
	// invalidated on media CRUD via a shared wp.media subscription — see
	// ./useMediaLibrary. A warm key paints instantly with no spinner and no fetch.
	const { media, loading, error, hasMore, loadMore } = useMediaLibrary( {
		provider: source?.provider || 'media_library',
		type: source?.type || '',
		month,
		search,
	} );

	// Modifier-aware selection: resolve against the visible list (`media`) so
	// Shift-click can range within what's on screen, then hand the full next
	// selection + anchor back up.
	const onSelect = ( item, { range } = {} ) => {
		const result = resolveSelection( { selected, visible: media, item, anchorId, range } );
		onSelectionChange( result.selected, result.anchorId );
	};

	return (
		<div className="sp-shaped-gallery-media-modal__browser">
			{ error && <p className="sp-shaped-gallery-browser__error">{ error }</p> }

			{ ! error && ( media.length > 0 || loading ) && (
				<div
					className={ `sp-shaped-gallery-mediagrid2${ loading && ! media.length ? ' is-loading' : '' }` }
					role="group"
					aria-label={ __( 'Media library', 'easy-lightbox-wp' ) }
					aria-busy={ loading }
				>
					{ media.map( ( item ) => (
						<MediaCard
							key={ item.id }
							item={ item }
							selected={ isSelected( selected, item.id ) }
							active={ activeId === item.id }
							onSelect={ onSelect }
							onActivate={ onActivate }
						/>
					) ) }
					{ loading && <SkeletonTiles count={ media.length ? SKELETONS_MORE : SKELETONS_FIRST } /> }
				</div>
			) }

			{ ! loading && ! error && 0 === media.length && (
				<p className="sp-shaped-gallery-browser__empty">{ __( 'No media found.', 'easy-lightbox-wp' ) }</p>
			) }

			{ hasMore && ! loading && (
				<div className="sp-shaped-gallery-browser__more">
					<button type="button" className="sp-shaped-gallery-btn sp-shaped-gallery-btn--secondary" onClick={ loadMore }>
						{ __( 'Load more', 'easy-lightbox-wp' ) }
					</button>
				</div>
			) }

			<div className="screen-reader-text" aria-live="polite">
				{ loading
					? __( 'Loading media…', 'easy-lightbox-wp' )
					: sprintf(
						/* translators: %d: number of media items shown. */
						_n( '%d item shown', '%d items shown', media.length, 'easy-lightbox-wp' ),
						media.length
					) }
			</div>
		</div>
	);
}
