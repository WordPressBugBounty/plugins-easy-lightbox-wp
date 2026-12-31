/**
 * Edit Album — the album's galleries as cards, and its own choices for each.
 *
 * A screen of the plugin's media window (AlbumWindow), the album's counterpart of
 * the media window's Edit Gallery. Cards are dragged to reorder (Alt + arrow keys
 * move the focused one), Sort A–Z and Reverse Order rearrange the lot, and × takes a
 * gallery out of the album. Clicking a card shows it in Gallery Details, where the
 * album's title, description and cover for it are set (empty = the gallery's own);
 * with no card chosen the panel is Album Details. One click on a card's title also
 * renames it in place (`TitleField`, the canvas cover's field), laid over the title
 * so the card does not move; it writes the title Gallery Details does. Each move,
 * removal and rearrangement is announced; focus stays on a moved card, or goes to the card that takes a removed
 * one's place.
 *
 * On the page the album was made on (`renamable`), Album Details holds the album's
 * name as a field: this window is where an existing album is changed, and the name
 * belongs with what the album is rather than with the cover settings in the sidebar.
 * The name is one more change held until "Update Album", so Discard Changes drops a
 * rename with the rest; it is handed on as `null` when unchanged, so an untouched
 * name never writes the album's title. Elsewhere the name is text.
 *
 * Changes are local until "Update Album" — the caller may be writing to a saved
 * album other pages show — so closing the window (×, Escape, the backdrop or Back)
 * with any change made asks first, and Discard Changes leaves the album as it was.
 * What counts as a change is {@see sameEntries} against the album as stored, and a
 * name that differs from the stored one. Removing a gallery takes it out of this
 * album only; the gallery itself is untouched.
 */
import { speak } from '@wordpress/a11y';
import { Spinner, VisuallyHidden } from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, closeSmall } from '@wordpress/icons';
import { AlbumWindow, ConfirmOverlay } from './AlbumWindow';
import CoverUpload from './CoverUpload';
import { AlbumDetails, CountText, FieldHead, GalleryDetails, GalleryStack } from './DetailsPanel';
import {
	cleanEntries,
	coverUrl,
	entryProblem,
	moveEntry,
	ownTitle,
	patchEntry,
	removeEntry,
	reverseEntries,
	sameEntries,
	shownTitle,
	sortEntriesByTitle,
} from './entries';
import { renamedTo } from './naming';
import TitleField from './TitleField';

/**
 * Where Enter and Escape in a card's title field hand the keyboard back: the card.
 *
 * @param {HTMLElement} field The title field.
 * @return {?HTMLElement} The card's button.
 */
const cardOf = ( field ) => field.closest( '.sp-shaped-album-ecard' )?.querySelector( '.sp-shaped-album-ecard__pick' );

/**
 * The note Gallery Details shows for a gallery a visitor will not see.
 *
 * @param {string} problem `entryProblem()` code.
 * @return {string} Note ('' for none).
 */
function problemNote( problem ) {
	switch ( problem ) {
		case '':
			return '';
		case 'missing':
			return __( 'This gallery was deleted, so visitors don’t see it in the album.', 'easy-lightbox-wp' );
		case 'trash':
			return __( 'It’s in Trash, so visitors don’t see it in the album.', 'easy-lightbox-wp' );
		case 'album':
			return __( 'This is an album, not a gallery, so visitors don’t see it here.', 'easy-lightbox-wp' );
		default:
			return __( 'Visitors see it once it’s published.', 'easy-lightbox-wp' );
	}
}

/**
 * A gallery's status, in the panel's words.
 *
 * @param {?Object} row REST row (undefined: deleted).
 * @return {string} Status.
 */
function statusOf( row ) {
	if ( ! row ) {
		return __( 'Deleted', 'easy-lightbox-wp' );
	}
	return 'publish' === row.status ? __( 'Published', 'easy-lightbox-wp' ) : row.statusLabel;
}

/**
 * @param {Object}   props
 * @param {Array}    props.entries          The album's entries.
 * @param {Object}   props.rows             Gallery id => REST row.
 * @param {Function} props.onSave           `( entries, name ) => Promise|void` — commit; `name` is the new
 *                                          album name, or null when it is unchanged.
 * @param {Array}    [props.saved]          The album as stored, to tell a change by; defaults to `entries`.
 * @param {Function} props.onClose          Close without changing anything.
 * @param {Function} [props.onAddGalleries] `( entries, name )` — switch to Add Galleries, keeping these edits.
 * @param {Function} [props.onEditGallery]  `( id, editUrl, entries, name )` — open a gallery for editing.
 * @param {string}   [props.albumTitle]     The album's stored name (its post title, entities and all).
 * @param {boolean}  [props.renamable]      Whether the name is a field here.
 * @param {?string}  [props.carriedName]    A rename carried from Add Galleries, or null.
 * @param {string}   [props.albumLayout]    Album layout id, for Album Details.
 * @param {number}   [props.albumColumns]   Album columns, for Album Details.
 * @return {JSX.Element} Window.
 */
export default function EditAlbumModal( {
	entries,
	saved,
	rows,
	onSave,
	onClose,
	onAddGalleries,
	onEditGallery,
	albumTitle = '',
	renamable = false,
	carriedName = null,
	albumLayout = 'grid',
	albumColumns = 3,
} ) {
	const [ list, setList ] = useState( () => cleanEntries( entries ) );
	// A post title is stored with its entities ("Nature &amp; Wildlife"); the field
	// shows it as it reads.
	const storedName = decodeEntities( albumTitle );
	const [ name, setName ] = useState( () => carriedName ?? storedName );
	const newName = renamable ? renamedTo( name, storedName ) : null;
	const [ activeId, setActiveId ] = useState( 0 );
	const [ dragging, setDragging ] = useState( -1 );
	const [ over, setOver ] = useState( -1 );
	const [ saving, setSaving ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ asking, setAsking ] = useState( false );
	// The card whose title is being typed in place, and where its title sits in it.
	const [ renaming, setRenaming ] = useState( null );
	const dragFrom = useRef( -1 );
	// The card to focus once the list has re-rendered: the one just moved, or the one
	// that took a removed card's place. Reordering re-inserts nodes, which can blur
	// the focused card; a removed card takes its focus with it.
	const focusId = useRef( 0 );
	const cardsRef = useRef( null );

	useEffect( () => {
		const id = focusId.current;
		focusId.current = 0;
		if ( id ) {
			cardsRef.current?.querySelector( `[data-entry="${ id }"]` )?.focus();
		}
	}, [ list ] );

	const changed = ! sameEntries( list, saved ?? entries ) || null !== newName;

	// Every way out of the window (×, Escape, the backdrop, Back) comes here.
	const requestClose = () => {
		if ( saving ) {
			return;
		}
		// Escape while the question is up answers it the safe way.
		if ( asking ) {
			setAsking( false );
			return;
		}
		if ( changed ) {
			setAsking( true );
			return;
		}
		onClose();
	};

	const active = useMemo( () => list.find( ( entry ) => entry.id === activeId ), [ list, activeId ] );
	const activeRow = active ? rows?.[ active.id ] : null;

	const save = () => {
		setSaving( true );
		setError( '' );
		Promise.resolve( onSave( list, newName ) )
			.then( () => setSaving( false ) )
			.catch( ( e ) => {
				setSaving( false );
				setError( e?.message || __( 'The album could not be updated.', 'easy-lightbox-wp' ) );
			} );
	};

	const titleOf = ( entry ) => shownTitle( entry, rows?.[ entry.id ] );

	const remove = ( id ) => {
		const index = list.findIndex( ( entry ) => entry.id === id );
		if ( index < 0 ) {
			return;
		}
		const next = list[ index + 1 ] || list[ index - 1 ];
		focusId.current = next ? next.id : 0;
		setList( ( current ) => removeEntry( current, id ) );
		if ( id === activeId ) {
			setActiveId( 0 );
		}
		speak(
			sprintf(
				/* translators: %s: gallery title. */
				__( '%s removed from the album.', 'easy-lightbox-wp' ),
				titleOf( list[ index ] )
			)
		);
	};

	const patch = ( fields ) => setList( ( current ) => patchEntry( current, active.id, fields ) );

	const onCardKey = ( event, index ) => {
		if ( ! event.altKey ) {
			return;
		}
		const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[ event.key ];
		if ( ! step ) {
			return;
		}
		event.preventDefault();
		const to = index + step;
		if ( to < 0 || to >= list.length ) {
			return;
		}
		focusId.current = list[ index ].id;
		setList( ( current ) => moveEntry( current, index, to ) );
		speak(
			sprintf(
				/* translators: 1: gallery title, 2: its new position, 3: galleries in the album. */
				__( '%1$s moved to position %2$d of %3$d.', 'easy-lightbox-wp' ),
				titleOf( list[ index ] ),
				to + 1,
				list.length
			)
		);
	};

	const sortByTitle = () => {
		setList( ( current ) => sortEntriesByTitle( current, titleOf ) );
		speak( __( 'Galleries sorted by title, A to Z.', 'easy-lightbox-wp' ) );
	};

	const reverse = () => {
		setList( reverseEntries );
		speak( __( 'Gallery order reversed.', 'easy-lightbox-wp' ) );
	};

	/* ---- Details panel ---- */

	let details;
	if ( active ) {
		const problem = entryProblem( activeRow );
		const entryTitle = String( active.title || '' );
		details = (
			<GalleryDetails
				title={ shownTitle( active, activeRow ) }
				cover={ coverUrl( active, activeRow, 'large' ) }
				count={ Number( activeRow?.count ) || 0 }
				layout={ activeRow?.layout || '' }
				status={ statusOf( activeRow ) }
				note={ problemNote( problem ) }
				actions={
					<>
						{ activeRow && onEditGallery && (
							<button type="button" className="sp-shaped-album-btn is-ghost" onClick={ () => onEditGallery( active.id, activeRow.editUrl, list, newName ) }>
								{ __( 'Edit Gallery', 'easy-lightbox-wp' ) }
							</button>
						) }
						<button type="button" className="sp-shaped-album-btn" onClick={ () => remove( active.id ) }>
							{ __( 'Remove from Album', 'easy-lightbox-wp' ) }
						</button>
					</>
				}
			>
				<div className="sp-shaped-album-field">
					<FieldHead
						htmlFor="sp-shaped-album-e-title"
						label={ __( 'Title', 'easy-lightbox-wp' ) }
						help={ __( 'Shown in this album only. The gallery keeps its own title everywhere else.', 'easy-lightbox-wp' ) }
						helpId="sp-shaped-album-e-title-help"
					/>
					<input
						id="sp-shaped-album-e-title"
						className="sp-shaped-album-input is-sm"
						value={ entryTitle }
						placeholder={ activeRow?.title || '' }
						autoComplete="off"
						aria-describedby="sp-shaped-album-e-title-help"
						onChange={ ( event ) => patch( { title: event.target.value } ) }
					/>
					{ entryTitle.trim() && (
						<button type="button" className="sp-shaped-album-linkbtn is-sm" onClick={ () => patch( { title: '' } ) }>
							{ __( 'Use the gallery’s title', 'easy-lightbox-wp' ) }
						</button>
					) }
				</div>
				<div className="sp-shaped-album-field">
					<FieldHead
						htmlFor="sp-shaped-album-e-desc"
						label={ __( 'Description', 'easy-lightbox-wp' ) }
						help={ __( 'Shown under the cover when Show description is on.', 'easy-lightbox-wp' ) }
						helpId="sp-shaped-album-e-desc-help"
					/>
					<textarea
						id="sp-shaped-album-e-desc"
						className="sp-shaped-album-input is-sm is-ta"
						rows={ 2 }
						value={ active.description }
						placeholder={ activeRow?.excerpt || __( 'Add a short description', 'easy-lightbox-wp' ) }
						aria-describedby="sp-shaped-album-e-desc-help"
						onChange={ ( event ) => patch( { description: event.target.value } ) }
					/>
				</div>
				{ activeRow && (
					<fieldset className="sp-shaped-album-field">
						<legend className="sp-shaped-album-field__lbl">{ __( 'Custom Cover', 'easy-lightbox-wp' ) }</legend>
						<CoverUpload />
					</fieldset>
				) }
			</GalleryDetails>
		);
	} else {
		details = (
			<AlbumDetails
				name={ storedName.trim() || __( 'Untitled Album', 'easy-lightbox-wp' ) }
				nameField={
					renamable ? { value: name, placeholder: __( 'Untitled Album', 'easy-lightbox-wp' ), onChange: setName } : null
				}
				count={ list.length }
				layout={ albumLayout }
				columns={ albumColumns }
				covers={ list.map( ( entry ) => coverUrl( entry, rows?.[ entry.id ], 'url' ) ) }
				hint={ __( 'Click a gallery to see its details. Drag the cards to reorder.', 'easy-lightbox-wp' ) }
			/>
		);
	}

	const actions = [
		{ id: 'back', label: __( 'Back', 'easy-lightbox-wp' ), back: true, onClick: requestClose },
		{ id: 'edit', label: __( 'Edit Album', 'easy-lightbox-wp' ), current: true },
		...( onAddGalleries ? [ { id: 'add', label: __( 'Add Galleries', 'easy-lightbox-wp' ), onClick: () => onAddGalleries( list, newName ) } ] : [] ),
	];

	return (
		<AlbumWindow
			label={ __( 'Edit Album', 'easy-lightbox-wp' ) }
			actions={ actions }
			title={ __( 'Edit Album', 'easy-lightbox-wp' ) }
			onClose={ requestClose }
			busy={ saving }
			overlay={
				asking && (
					<ConfirmOverlay
						title={ __( 'Discard your changes to this album?', 'easy-lightbox-wp' ) }
						body={
							renamable
								? __( 'The name, order, removals and the titles, descriptions and covers you changed here are lost. The album stays as it was.', 'easy-lightbox-wp' )
								: __( 'The order, removals and the titles, descriptions and covers you changed here are lost. The album stays as it was.', 'easy-lightbox-wp' )
						}
						confirm={ __( 'Discard Changes', 'easy-lightbox-wp' ) }
						onKeep={ () => setAsking( false ) }
						onConfirm={ onClose }
					/>
				)
			}
			footer={
				<>
					<span className="sp-shaped-gallery-media-modal__count">
						{ sprintf(
							/* translators: %d: number of galleries in the album. */
							_n( '%d gallery', '%d galleries', list.length, 'easy-lightbox-wp' ),
							list.length
						) }
					</span>
					<p className="sp-shaped-album-sel__sum is-err" role="status">
						{ error }
					</p>
					<button type="button" className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary" disabled={ saving } onClick={ save }>
						{ saving && <Spinner /> }
						{ __( 'Update Album', 'easy-lightbox-wp' ) }
					</button>
				</>
			}
		>
			<section className="sp-shaped-gallery-media-modal__main sp-shaped-album-modal__main">
				<div className="sp-shaped-album-rhint">
					<span id="sp-shaped-album-rhint">{ __( 'Drag and drop to reorder galleries.', 'easy-lightbox-wp' ) }</span>
					<VisuallyHidden id="sp-shaped-album-rkeys">
						{ __( 'Press Alt and an arrow key to move the focused gallery.', 'easy-lightbox-wp' ) }
					</VisuallyHidden>
					<span className="sp-shaped-album-rhint__r">
						<button
							type="button"
							className="sp-shaped-album-obtn"
							disabled={ list.length < 2 }
							onClick={ sortByTitle }
						>
							{ __( 'Sort A–Z', 'easy-lightbox-wp' ) }
						</button>
						<button type="button" className="sp-shaped-album-obtn" disabled={ list.length < 2 } onClick={ reverse }>
							{ __( 'Reverse Order', 'easy-lightbox-wp' ) }
						</button>
					</span>
				</div>

				{ ! list.length && <p className="sp-shaped-album-empty">{ __( 'This album has no galleries.', 'easy-lightbox-wp' ) }</p> }

				<ol ref={ cardsRef } className="sp-shaped-album-ecards" aria-label={ __( 'Galleries in this album', 'easy-lightbox-wp' ) }>
					{ list.map( ( entry, index ) => {
						const row = rows?.[ entry.id ];
						const title = shownTitle( entry, row );
						const count = Number( row?.count ) || 0;
						const problem = entryProblem( row );
						const typing = renaming?.id === entry.id;
						return (
							<li
								key={ entry.id }
								className={ [
									'sp-shaped-album-ecard',
									entry.id === activeId ? 'is-active' : '',
									index === dragging ? 'is-dragging' : '',
									index === over && index !== dragging ? 'is-over' : '',
									problem ? 'has-problem' : '',
									typing ? 'is-renaming' : '',
								].filter( Boolean ).join( ' ' ) }
								// A drag from the field would carry the card off instead of
								// selecting the text.
								draggable={ ! typing }
								onDragStart={ () => {
									dragFrom.current = index;
									setDragging( index );
								} }
								onDragEnter={ () => setOver( index ) }
								onDragOver={ ( event ) => event.preventDefault() }
								onDragEnd={ () => {
									setDragging( -1 );
									setOver( -1 );
								} }
								onDrop={ ( event ) => {
									event.preventDefault();
									if ( dragFrom.current > -1 ) {
										setList( ( current ) => moveEntry( current, dragFrom.current, index ) );
									}
									dragFrom.current = -1;
									setDragging( -1 );
									setOver( -1 );
								} }
							>
								<button
									type="button"
									className="sp-shaped-album-ecard__pick"
									data-entry={ entry.id }
									aria-pressed={ entry.id === activeId }
									aria-describedby="sp-shaped-album-rkeys"
									title={ __( 'Alt + arrow keys move it', 'easy-lightbox-wp' ) }
									onClick={ ( event ) => {
										setActiveId( entry.id );
										// The title is text, and one click goes into text, as on
										// the canvas. The field is laid over the title where it
										// is, measured now, so nothing in the card moves.
										const shown = event.target.closest( '.sp-shaped-album-ecard__t' );
										if ( shown ) {
											setRenaming( { id: entry.id, top: shown.offsetTop, height: shown.offsetHeight } );
										}
									} }
									onKeyDown={ ( event ) => onCardKey( event, index ) }
								>
									<GalleryStack url={ coverUrl( entry, row, 'large' ) } count={ count } />
									<span className="sp-shaped-album-ecard__t">{ title }</span>
									<span className="sp-shaped-album-ecard__m">
										{ problem ? problemNote( problem ) : row?.layoutLabel }
										<CountText count={ count } />
									</span>
								</button>
								<button
									type="button"
									className="sp-shaped-album-ecard__rm"
									aria-label={ sprintf(
										/* translators: %s: gallery title. */
										__( 'Remove %s', 'easy-lightbox-wp' ),
										title
									) }
									onClick={ () => remove( entry.id ) }
								>
									<Icon icon={ closeSmall } size={ 16 } />
								</button>
								{ typing && (
									<TitleField
										className="sp-shaped-album-ecard__field"
										style={ { top: renaming.top, minHeight: renaming.height } }
										initial={ title }
										placeholder={ row?.title || '' }
										returnTo={ cardOf }
										onCommit={ ( value ) => {
											setRenaming( null );
											setList( ( current ) => patchEntry( current, entry.id, { title: ownTitle( value, row ) } ) );
										} }
										onCancel={ () => setRenaming( null ) }
									/>
								) }
							</li>
						);
					} ) }
				</ol>
			</section>
			{ details }
		</AlbumWindow>
	);
}
