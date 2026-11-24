/**
 * Edit Album — the album's galleries as cards, and its own choices for each.
 *
 * A screen of the plugin's media window (AlbumWindow), the album's counterpart of
 * the media window's Edit Gallery. Cards are dragged to reorder (Alt + arrow keys
 * move the focused one), Sort A–Z and Reverse Order rearrange the lot, and × takes a
 * gallery out of the album. Clicking a card shows it in Gallery Details, where the
 * album's title, description and cover for it are set (empty = the gallery's own);
 * with no card chosen the panel is Album Details. Each move, removal and rearrangement
 * is announced; focus stays on a moved card, or goes to the card that takes a removed
 * one's place.
 *
 * Changes are local until "Update Album" — the caller may be writing to a saved
 * album other pages show — so closing the window (×, Escape, the backdrop or Back)
 * with any change made asks first, and Discard Changes leaves the album as it was.
 * What counts as a change is {@see sameEntries} against the album as stored. Removing
 * a gallery takes it out of this album only; the gallery itself is untouched.
 */
import { speak } from '@wordpress/a11y';
import { Spinner, VisuallyHidden } from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, closeSmall } from '@wordpress/icons';
import { InfoTip } from '@shaped-gallery/components';
import { AlbumWindow, ConfirmOverlay } from './AlbumWindow';
import CoverUpload from './CoverUpload';
import { AlbumDetails, CountText, GalleryDetails, GalleryStack } from './DetailsPanel';
import {
	cleanEntries,
	coverUrl,
	entryProblem,
	moveEntry,
	patchEntry,
	removeEntry,
	reverseEntries,
	sameEntries,
	shownTitle,
	sortEntriesByTitle,
} from './entries';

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
 * A field's label with its help behind an info icon beside it, so the panel reads as
 * labels and values. The tooltip describes only the icon, so the help also stays the
 * field's own description (`aria-describedby` on a hidden copy, `helpId`).
 *
 * @param {Object} props
 * @param {string} props.htmlFor The field's id.
 * @param {string} props.label   Label.
 * @param {string} props.help    Help text.
 * @param {string} props.helpId  Id for the field's `aria-describedby`.
 * @return {JSX.Element} Label row.
 */
function FieldHead( { htmlFor, label, help, helpId } ) {
	return (
		<>
			<div className="sp-shaped-album-field__head">
				<label className="sp-shaped-album-field__lbl" htmlFor={ htmlFor }>
					{ label }
				</label>
				<InfoTip text={ help } />
			</div>
			<VisuallyHidden id={ helpId }>{ help }</VisuallyHidden>
		</>
	);
}

/**
 * @param {Object}   props
 * @param {Array}    props.entries          The album's entries.
 * @param {Object}   props.rows             Gallery id => REST row.
 * @param {Function} props.onSave           `( entries ) => Promise|void` — commit.
 * @param {Array}    [props.saved]          The album as stored, to tell a change by; defaults to `entries`.
 * @param {Function} props.onClose          Close without changing anything.
 * @param {Function} [props.onAddGalleries] `( entries )` — switch to Add Galleries, keeping these edits.
 * @param {Function} [props.onEditGallery]  `( id, editUrl, entries )` — open a gallery for editing.
 * @param {string}   [props.albumTitle]     Album name, for Album Details.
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
	albumLayout = 'grid',
	albumColumns = 3,
} ) {
	const [ list, setList ] = useState( () => cleanEntries( entries ) );
	const [ activeId, setActiveId ] = useState( 0 );
	const [ dragging, setDragging ] = useState( -1 );
	const [ over, setOver ] = useState( -1 );
	const [ saving, setSaving ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ asking, setAsking ] = useState( false );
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

	const changed = ! sameEntries( list, saved ?? entries );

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
		Promise.resolve( onSave( list ) )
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
		const ownTitle = String( active.title || '' );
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
							<button type="button" className="sp-shaped-album-btn is-ghost" onClick={ () => onEditGallery( active.id, activeRow.editUrl, list ) }>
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
						value={ ownTitle }
						placeholder={ activeRow?.title || '' }
						autoComplete="off"
						aria-describedby="sp-shaped-album-e-title-help"
						onChange={ ( event ) => patch( { title: event.target.value } ) }
					/>
					{ ownTitle.trim() && (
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
				name={ albumTitle || __( 'Untitled Album', 'easy-lightbox-wp' ) }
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
		...( onAddGalleries ? [ { id: 'add', label: __( 'Add Galleries', 'easy-lightbox-wp' ), onClick: () => onAddGalleries( list ) } ] : [] ),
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
						body={ __( 'The order, removals and the titles, descriptions and covers you changed here are lost. The album stays as it was.', 'easy-lightbox-wp' ) }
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
						return (
							<li
								key={ entry.id }
								className={ [
									'sp-shaped-album-ecard',
									entry.id === activeId ? 'is-active' : '',
									index === dragging ? 'is-dragging' : '',
									index === over && index !== dragging ? 'is-over' : '',
									problem ? 'has-problem' : '',
								].filter( Boolean ).join( ' ' ) }
								draggable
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
									onClick={ () => setActiveId( entry.id ) }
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
							</li>
						);
					} ) }
				</ol>
			</section>
			{ details }
		</AlbumWindow>
	);
}
