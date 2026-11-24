/**
 * Add Galleries' selection — pure operations on the list of picks.
 *
 * A pick is one of two:
 *
 * - a saved gallery — `{ key, type: 'saved', id }`;
 * - a gallery made in the window and not saved yet —
 *   `{ key, type: 'new', name, layout, items }`.
 *
 * ShapedGallery Pro's module (§26), less its third kind, a gallery built on a page,
 * which this build cannot make reusable from the window.
 *
 * New galleries are only saved when "Add to Album" is pressed, so backing
 * out of the window leaves nothing behind; once saved a pick carries its post `id`,
 * and a failed save is marked `failed` (with the server's `error`, when it gave one)
 * so Retry knows which ones are left. Picks keep the order they were made in, which
 * is the order they join the album.
 */
import { __, _n, sprintf } from '@wordpress/i18n';

/**
 * The key a saved gallery's card, thumbnail and pick share.
 *
 * @param {number} id Gallery post id.
 * @return {string} Key.
 */
export const savedKey = ( id ) => `g${ Number( id ) }`;

/**
 * Pick a saved gallery, or un-pick it when it is already picked.
 *
 * @param {Array}  picks Picks.
 * @param {number} id    Gallery post id.
 * @return {Array} Picks.
 */
export function togglePick( picks, id ) {
	const key = savedKey( id );
	return picks.some( ( pick ) => pick.key === key )
		? picks.filter( ( pick ) => pick.key !== key )
		: [ ...picks, { key, type: 'saved', id: Number( id ) } ];
}

/**
 * Drop one pick.
 *
 * @param {Array}  picks Picks.
 * @param {string} key   Pick key.
 * @return {Array} Picks.
 */
export const removePick = ( picks, key ) => picks.filter( ( pick ) => pick.key !== key );

/**
 * Put a finished New Gallery in the selection, or replace the one it was edited from
 * in place, so editing never moves it.
 *
 * A replaced pick that was already saved keeps its `id`. Without it the pick read as
 * unsaved again ({@see unsaved()}), and the next Add created the same gallery a second
 * time — a published post nobody asked for. The window offers no Edit Gallery once a
 * pick is saved; this is what keeps a way in that was missed from duplicating it.
 *
 * @param {Array}  picks Picks.
 * @param {Object} draft `{ name, layout, items }`.
 * @param {string} key   The new pick's key, or the edited one's.
 * @return {Array} Picks.
 */
export function putNew( picks, draft, key ) {
	const pick = { key, type: 'new', name: draft.name.trim(), layout: draft.layout, items: draft.items };
	const keepId = ( entry ) => ( Number( entry.id ) > 0 ? { ...pick, id: entry.id } : pick );
	return picks.some( ( entry ) => entry.key === key )
		? picks.map( ( entry ) => ( entry.key === key ? keepId( entry ) : entry ) )
		: [ ...picks, pick ];
}

/**
 * Merge fields into one pick.
 *
 * @param {Array}  picks Picks.
 * @param {string} key   Pick key.
 * @param {Object} patch Fields.
 * @return {Array} Picks.
 */
export const patchPick = ( picks, key, patch ) =>
	picks.map( ( pick ) => ( pick.key === key ? { ...pick, ...patch } : pick ) );

/**
 * New galleries still to be saved.
 *
 * @param {Array} picks Picks.
 * @return {Array} Picks.
 */
export const unsaved = ( picks ) => picks.filter( ( pick ) => 'new' === pick.type && ! pick.id );

/**
 * What this window has already saved: new galleries that carry an id.
 *
 * Counted from the picks rather than from one run of Add, because a gallery saved by
 * an earlier try that then failed is still saved, and still not in the album.
 *
 * @param {Array} picks Picks.
 * @return {{saved: number}} Counts.
 */
export const savedSoFar = ( picks ) => ( {
	saved: picks.filter( ( pick ) => 'new' === pick.type && Number( pick.id ) > 0 ).length,
} );

/**
 * The gallery ids the album gains, in pick order — once every new one is created.
 *
 * @param {Array} picks Picks.
 * @return {Array<number>} Ids.
 */
export const pickedIds = ( picks ) => picks.map( ( pick ) => Number( pick.id ) ).filter( ( id ) => id > 0 );

/**
 * What New Gallery still needs before it can join the selection.
 *
 * @param {Object} draft `{ name, items }`.
 * @return {{name: boolean, photos: boolean}} True for each missing part.
 */
export const draftMissing = ( draft ) => ( {
	name: ! String( draft?.name || '' ).trim(),
	photos: ! ( draft?.items || [] ).length,
} );

/**
 * Whether New Gallery holds anything the user would lose.
 *
 * @param {Object} draft `{ name, items }`.
 * @return {boolean} True when it is still empty.
 */
export const draftEmpty = ( draft ) => ! String( draft?.name || '' ).trim() && ! ( draft?.items || [] ).length;

/**
 * The selection bar's one line: where the picks go, or what went wrong.
 *
 * @param {number}  count       Picks.
 * @param {boolean} [replacing] Whether the picks replace sample galleries (`replaceSamples()`).
 * @return {string} Line ('' with nothing picked).
 */
export function pickSummary( count, replacing = false ) {
	if ( ! count ) {
		return '';
	}
	if ( replacing ) {
		return count > 1
			? __( 'They take the sample galleries’ place, in the order you picked them.', 'easy-lightbox-wp' )
			: __( 'It takes the sample galleries’ place.', 'easy-lightbox-wp' );
	}
	return count > 1
		? __( 'They join the end of the album, in the order you picked them.', 'easy-lightbox-wp' )
		: __( 'It joins the end of the album.', 'easy-lightbox-wp' );
}

/**
 * The words of the "discard?" question, per reason.
 *
 * - `close` / `edit` — leaving the window (or switching to Edit Album) with picks,
 *   or closing it while it holds changes made in Edit Album (`carried`).
 * - `clear` — clearing a selection that holds galleries made in the window.
 * - `draft` — backing out of New Gallery with a name or photos chosen.
 *
 * @param {string}  reason    'close' | 'edit' | 'clear' | 'draft'.
 * @param {Array}   picks     Picks.
 * @param {boolean} [carried] Whether it holds unsaved changes made in Edit Album.
 * @return {{title: string, body: string, confirm: string}} Copy.
 */
export function discardCopy( reason, picks, carried = false ) {
	if ( 'draft' === reason ) {
		return {
			title: __( 'Discard this gallery?', 'easy-lightbox-wp' ),
			body: __( 'Its name and photo selection will be lost.', 'easy-lightbox-wp' ),
			confirm: __( 'Discard', 'easy-lightbox-wp' ),
		};
	}

	if ( 'clear' === reason ) {
		const made = picks.filter( ( pick ) => 'new' === pick.type ).length;
		return {
			title: __( 'Clear the selection?', 'easy-lightbox-wp' ),
			body:
				1 === made
					? __( 'The new gallery you made here will be lost. Nothing else changes.', 'easy-lightbox-wp' )
					: sprintf(
						/* translators: %d: number of galleries made in the window. */
						_n(
							'The %d new gallery you made here will be lost. Nothing else changes.',
							'The %d new galleries you made here will be lost. Nothing else changes.',
							made,
							'easy-lightbox-wp'
						),
						made
					),
			confirm: __( 'Clear', 'easy-lightbox-wp' ),
		};
	}

	// Closing also drops what Edit Album handed over (switching back keeps it).
	const lost = 'edit' !== reason && carried;

	if ( lost && ! picks.length ) {
		return {
			title: __( 'Discard your changes to this album?', 'easy-lightbox-wp' ),
			body: __( 'Your changes in Edit Album are lost. The album stays as it was.', 'easy-lightbox-wp' ),
			confirm: __( 'Discard Changes', 'easy-lightbox-wp' ),
		};
	}

	let body = __( 'Nothing is added to the album.', 'easy-lightbox-wp' );
	if ( 'edit' === reason ) {
		body = __( 'Edit Album opens without them.', 'easy-lightbox-wp' );
	} else if ( lost ) {
		body = __( 'Nothing is added to the album, and your changes in Edit Album are lost too.', 'easy-lightbox-wp' );
	}

	return {
		title: sprintf(
			/* translators: %d: number of picked galleries. */
			_n( 'Discard %d selected gallery?', 'Discard %d selected galleries?', picks.length, 'easy-lightbox-wp' ),
			picks.length
		),
		body,
		confirm: __( 'Discard', 'easy-lightbox-wp' ),
	};
}
