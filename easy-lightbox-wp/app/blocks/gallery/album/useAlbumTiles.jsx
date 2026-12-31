/**
 * One cover on the album canvas, picked out for its own tools.
 *
 * Selection goes one level at a time, as with core's nested blocks: a click on an
 * album that is not selected selects the album (the whole block, with its tools),
 * and only a click on a cover of the selected album selects that cover. The block
 * toolbar then carries that gallery's tools instead of the album's (TileToolbar),
 * the way core's own toolbar follows a selected child block; its block icon goes
 * back up to the album (useBlockIconSelectsAlbum), as do Escape on the cover and a
 * click beside the covers.
 * Picking a cover on the first click left no way to select the album itself: the
 * covers fill it, and the gaps between them were the only other target. A cover is not a child block — it is drawn by the
 * gallery preview — so this hook holds which one is selected and hands the preview a
 * `tileChrome` that marks it up: selectable by mouse and keyboard, outlined while
 * selected, and with the inline title field while it is being renamed. A cover a
 * visitor will not see (deleted, a draft, in the Trash…) carries a badge saying so, and
 * its accessible name says it too — the count line, which used to, can be switched off.
 *
 * Every change is the album's own choice for that gallery, written through the same
 * `save` the album windows use, so it saves and undoes with the album. The gallery
 * itself is never touched here; Edit Gallery opens it.
 */
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { entryProblem, galleryIdOf, ownTitle, patchEntry, problemLabel, shownTitle } from './entries';
import { takeReturn } from './navigate';
import TitleField from './TitleField';

/** One snackbar for every rename, so a second replaces the first. */
const NOTICE_ID = 'sp-shaped-album-tile-title';

/**
 * Where Enter and Escape in a cover's title field hand the keyboard back: the cover,
 * focusable again once the field is gone.
 *
 * @param {HTMLElement} field The title field.
 * @return {?HTMLElement} The cover.
 */
const coverOf = ( field ) => field.closest( '.sp-shaped-gallery__item' );

/**
 * @param {Object}   args
 * @param {Array}    args.entries    The album's entries.
 * @param {Object}   args.rows       Gallery id => REST row.
 * @param {Function} args.save       `( entries ) => void` — the album's writer.
 * @param {boolean}  args.isSelected Whether the album block is selected.
 * @return {Object} `{ entry, row, clear, startRename, tileChrome, onCanvasClick }`;
 *                  `entry` is the selected cover's entry, or null.
 */
export default function useAlbumTiles( { entries, rows, save, isSelected } ) {
	const postId = useSelect( ( select ) => select( 'core/editor' )?.getCurrentPostId?.() ?? 0, [] );
	const [ selectedId, setSelectedId ] = useState( 0 );
	const [ renaming, setRenaming ] = useState( false );
	const { createSuccessNotice } = useDispatch( noticesStore );

	// Undo in a snackbar runs later, against whatever the album is by then.
	const latest = useRef( { entries, save } );
	useEffect( () => {
		latest.current = { entries, save };
	}, [ entries, save ] );

	// A cover is only selected inside a selected block, and never one the album does
	// not have.
	const entry = ( isSelected && entries.find( ( item ) => item.id === selectedId ) ) || null;
	const row = entry ? rows?.[ entry.id ] || null : null;

	// Whether the album was already selected when the pointer went down on a cover.
	// Core selects the block as the press focuses the cover, before the click lands,
	// so the click alone cannot tell a first click from a second.
	const selectedNow = useRef( isSelected );
	const pickable = useRef( true );
	useEffect( () => {
		selectedNow.current = isSelected;
	} );

	const select = useCallback( ( id ) => {
		setSelectedId( id );
		setRenaming( false );
	}, [] );

	const clear = useCallback( () => select( 0 ), [ select ] );

	// Back from Edit Gallery: the cover the user left from is selected again. Keyed
	// on the open post, which core may switch back only after this block mounts.
	useEffect( () => {
		const id = takeReturn( postId );
		if ( id ) {
			select( id );
		}
	}, [ postId, select ] );

	// Only on the way out — the block going from selected to not. A click can pick a
	// cover a moment before core marks the block selected, and a cover restored on
	// coming back is picked before the block is; both must survive.
	const wasSelected = useRef( isSelected );
	useEffect( () => {
		if ( wasSelected.current && ! isSelected ) {
			clear();
		}
		wasSelected.current = isSelected;
	}, [ isSelected, clear ] );

	// A cover the album drops (removed, or undone away) is let go — but only once it
	// was there: a placement's entries load after it mounts, and a cover restored
	// on coming back must wait for them.
	const present = entries.some( ( item ) => item.id === selectedId );
	const wasPresent = useRef( present );
	useEffect( () => {
		if ( wasPresent.current && ! present ) {
			clear();
		}
		wasPresent.current = present;
	}, [ present, clear ] );

	const write = useCallback( ( id, patch ) => {
		latest.current.save( patchEntry( latest.current.entries, id, patch ) );
	}, [] );

	const rename = useCallback(
		( value ) => {
			setRenaming( false );
			if ( ! entry ) {
				return;
			}
			const before = entry.title;
			const title = ownTitle( value, row );
			if ( title === before ) {
				return;
			}
			write( entry.id, { title } );

			const galleryTitle = shownTitle( {}, row );
			createSuccessNotice(
				title
					? sprintf(
						/* translators: 1: the title in this album, 2: the gallery's own title. */
						__( 'Shown as “%1$s” in this album. The gallery keeps “%2$s”.', 'easy-lightbox-wp' ),
						title,
						galleryTitle
					)
					: __( 'Back to the gallery’s own title.', 'easy-lightbox-wp' ),
				{
					id: NOTICE_ID,
					type: 'snackbar',
					actions: [ { label: __( 'Undo', 'easy-lightbox-wp' ), onClick: () => write( entry.id, { title: before } ) } ],
				}
			);
		},
		[ entry, row, write, createSuccessNotice ]
	);

	const startRename = useCallback( () => setRenaming( true ), [] );

	const total = entries.length;

	/**
	 * The preview's per-tile markup (see GalleryPreview's `tileChrome`).
	 *
	 * @param {Object} item  Preview MediaItem.
	 * @param {number} index Position on the canvas.
	 * @return {?Object} `{ className, props, title, children }`.
	 */
	const tileChrome = ( item, index ) => {
		const id = galleryIdOf( item );
		if ( ! id ) {
			return null;
		}
		const on = entry?.id === id;
		const editing = on && renaming;
		// Not while the rows are still loading or failed: nothing is known yet.
		const status = rows && Object.keys( rows ).length ? problemLabel( entryProblem( rows[ id ] ) ) : '';
		const position = sprintf(
			/* translators: 1: gallery title, 2: position in the album, 3: galleries in the album. */
			__( '%1$s, %2$d of %3$d', 'easy-lightbox-wp' ),
			item.title,
			index + 1,
			total
		);
		// The lock badge is drawn by the preview; its words belong in the name too,
		// which replaces the tile's own text.
		const note = status || ( item.locked ? __( 'Password protected', 'easy-lightbox-wp' ) : '' );

		return {
			className: `is-album-tile${ on ? ' is-selected' : '' }${ status ? ' has-problem' : '' }`,
			props: editing
				? {}
				: {
					role: 'button',
					tabIndex: 0,
					'aria-pressed': on,
					'aria-label': note
						? sprintf(
							/* translators: 1: gallery title and its position ("Trips, 2 of 5"), 2: why visitors don't see it, or that it needs a password. */
							__( '%1$s. %2$s', 'easy-lightbox-wp' ),
							position,
							note
						)
						: position,
					onPointerDown: () => {
						pickable.current = selectedNow.current;
					},
					onClick: ( event ) => {
						const ok = pickable.current;
						pickable.current = true;
						// The title is text, and one click goes into text, as it does
						// into a nested block's paragraph: renamed in place from any
						// level (Pro's rule). It used to take a double-click, which read
						// as a click that did nothing on a title drawn with a text
						// cursor. The one-level-at-a-time rule stays for the rest of the
						// cover, which is what leaves the album itself a target.
						if ( event.target.closest( '.sp-shaped-gallery__title' ) ) {
							select( id );
							setRenaming( true );
						} else if ( ok && ! on ) {
							select( id );
						}
					},
					onKeyDown: ( event ) => {
						if ( event.target !== event.currentTarget ) {
							return;
						}
						if ( 'Enter' === event.key || ' ' === event.key ) {
							event.preventDefault();
							select( id );
						} else if ( 'Escape' === event.key && on ) {
							event.stopPropagation();
							clear();
						}
					},
				},
			title: editing ? (
				<TitleField
					initial={ shownTitle( entry, row ) }
					placeholder={ shownTitle( {}, row ) }
					onCommit={ rename }
					onCancel={ () => setRenaming( false ) }
					returnTo={ coverOf }
				/>
			) : null,
			// No "Custom cover" badge in this build: covers are always the gallery's
			// first photo here (§26), whatever Pro stored.
			children: status ? (
				<span className="sp-shaped-album-tile__badges">
					<span className="sp-shaped-album-tile__badge is-problem">{ status }</span>
				</span>
			) : null,
		};
	};

	// A click on the album outside every cover goes back to the album's own tools.
	const onCanvasClick = ( event ) => {
		if ( entry && ! event.target.closest( '.sp-shaped-gallery__item' ) ) {
			clear();
		}
	};

	return { entry, row, clear, startRename, tileChrome, onCanvasClick };
}
