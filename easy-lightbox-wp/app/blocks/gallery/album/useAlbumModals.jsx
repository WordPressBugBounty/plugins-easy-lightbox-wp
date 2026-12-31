/**
 * The album's two windows — Add Galleries and Edit Album — wired to one `save`.
 *
 * Shared by every place an album is edited: its own saved post (where `save` sets the
 * block's attribute) and a page that places it (where `save` edits the saved album,
 * which core then saves together with the page). The windows never know which.
 *
 * The two are screens of one window and switch through its Actions sidebar. Edits
 * made in Edit Album are carried to Add Galleries and back, so switching never loses
 * them; nothing reaches the album until one of the two commits, and closing either
 * while it holds such changes asks first (Edit Album compares against `entries`, the
 * album as stored, because what it is handed may already be the carried edits).
 * A switch is drawn as one window changing screens, not one closing and another
 * opening ({@see AlbumSwitchContext}).
 *
 * On the page an album was made on the caller passes `rename`, and Edit Album shows
 * the name as a field. A rename is held with the other edits — carried to Add
 * Galleries and back (`pendingName`, which Add Galleries' heading follows) — and
 * written only when either window commits, after the galleries.
 *
 * Closing hands focus back to what opened the window (core's Modal does that). When
 * that control is gone — the empty album's Add Galleries button, replaced by covers
 * once galleries are added — focus goes to the album block instead of the page body.
 *
 * **Replace** is Add Galleries told it replaces an Album Demo's sample galleries
 * (`SampleNotice`): the same picker, whose picks take the samples' place
 * (`replaceSamples()`). It lists no sample gallery at all (`samples=exclude`), the
 * album's own or another demo's: picked, one would go straight back in. There is no
 * switch to Edit Album: the window does one thing. The samples themselves are not
 * trashed. In a page the change is an
 * edit of the saved album until the page is saved, and an album pointing at a
 * trashed gallery drops it, so the snackbar says where the samples are instead.
 */
import { dispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { _n, sprintf } from '@wordpress/i18n';
import AddGalleriesModal from './AddGalleriesModal';
import { AlbumSwitchContext } from './AlbumWindow';
import EditAlbumModal from './EditAlbumModal';
import useOpenSaved from './navigate';
import { appendGalleries, coverUrl, replaceSamples, sameEntries } from './entries';
import { clampAttributes } from '@shaped-gallery/components/pro/features';

/**
 * Say that the samples were replaced, what is left to do, and where they are now.
 *
 * @param {number} count Sample galleries replaced.
 */
function announceReplaced( count ) {
	dispatch( 'core/notices' ).createSuccessNotice(
		sprintf(
			/* translators: %d: number of sample galleries replaced. */
			_n(
				'%d sample gallery replaced. Save to keep the change. The sample is still in Galleries & Albums, where you can move it to the Trash.',
				'%d sample galleries replaced. Save to keep the change. The samples are still in Galleries & Albums, where you can move them to the Trash.',
				count,
				'easy-lightbox-wp'
			),
			count
		),
		{ type: 'snackbar', id: 'sp-shaped-album-samples-replaced' }
	);
}

/**
 * @param {Object}   args
 * @param {Array}    args.entries      The album's entries.
 * @param {Object}   args.rows         Gallery id => REST row.
 * @param {Function} args.save         `( entries ) => Promise|void`.
 * @param {string}   [args.albumTitle] Album name, for headings.
 * @param {Function} [args.rename]     `( name )` — rename the album; omitted where it is not renamed here.
 * @param {Object}   [args.attributes] The album block's attributes, for Album Details.
 * @param {Object}   [args.blockRef]   Ref to the album block's element: focus lands there on close
 *                                     when what opened the window is gone.
 * @return {{openAdd: Function, openEdit: Function, openReplace: Function, modals: JSX.Element}} Openers and the open window.
 */
export default function useAlbumModals( { entries, rows, save, albumTitle = '', rename = null, attributes = {}, blockRef } ) {
	const [ open, setOpen ] = useState( null );
	// Edits made in Edit Album before switching to Add Galleries, so adding keeps them.
	const [ pending, setPending ] = useState( null );
	// A rename made there, likewise (null: the name is unchanged).
	const [ pendingName, setPendingName ] = useState( null );
	// The sample gallery ids the open Replace window replaces.
	const [ samples, setSamples ] = useState( [] );
	// Whether the open window came from the other one rather than from the block.
	const [ switched, setSwitched ] = useState( false );
	const openSaved = useOpenSaved();

	/**
	 * Open a window: from the block (a fresh open) or from the other window (a switch).
	 *
	 * @param {string}  screen   'add' | 'edit'.
	 * @param {boolean} isSwitch Whether it replaces the window already open.
	 */
	const show = ( screen, isSwitch ) => {
		setSwitched( isSwitch );
		setOpen( screen );
	};

	const close = () => {
		setOpen( null );
		setPending( null );
		setPendingName( null );
		setSamples( [] );
		setSwitched( false );
		// After core's Modal has returned focus on unmount, which it does synchronously.
		window.requestAnimationFrame( () => {
			const active = window.document.activeElement;
			if ( ! active || active === window.document.body ) {
				blockRef?.current?.focus();
			}
		} );
	};

	const base = pending || entries;
	// Every cover is its gallery's first photo in this build (§26), so the windows
	// show the album as the page does: no album-owned cover images, and the layout
	// the capability map draws (a Pro album's Metro is Grid here).
	// What Replace leaves of the album: Album Details shows it as it will be.
	const kept = base.filter( ( entry ) => ! samples.includes( entry.id ) );
	// Galleries first, then the name: each commit is one save plus, when renamed, one
	// title edit, both landing before the window closes.
	const commit = ( list, name ) =>
		Promise.resolve( save( list ) ).then( () => {
			if ( rename && null !== name ) {
				rename( name );
			}
		} );
	const album = {
		albumTitle,
		albumLayout: clampAttributes( attributes ).layout || 'grid',
		albumColumns: Number( attributes.columns?.desktop ) || 3,
	};

	const modals = (
		<AlbumSwitchContext.Provider value={ switched }>
			{ 'add' === open && (
				<AddGalleriesModal
					{ ...album }
					albumTitle={ pendingName ?? albumTitle }
					inAlbum={ base.map( ( entry ) => entry.id ) }
					albumCovers={ base.map( ( entry ) => coverUrl( entry, rows?.[ entry.id ], 'url' ) ) }
					onClose={ close }
					onEditAlbum={ () => show( 'edit', true ) }
					carried={ ( null !== pending && ! sameEntries( pending, entries ) ) || null !== pendingName }
					onAdd={ ( ids ) => commit( appendGalleries( base, ids ), pendingName ).then( close ) }
				/>
			) }
			{ 'replace' === open && (
				<AddGalleriesModal
					{ ...album }
					replacing={ samples.length }
					inAlbum={ kept.map( ( entry ) => entry.id ) }
					albumCovers={ kept.map( ( entry ) => coverUrl( entry, rows?.[ entry.id ], 'url' ) ) }
					onClose={ close }
					onAdd={ ( ids ) =>
						Promise.resolve( save( replaceSamples( base, samples, ids ) ) ).then( () => {
							const count = samples.length;
							close();
							announceReplaced( count );
						} )
					}
				/>
			) }
			{ 'edit' === open && (
				<EditAlbumModal
					{ ...album }
					entries={ base }
					saved={ entries }
					rows={ rows }
					renamable={ !! rename }
					carriedName={ pendingName }
					onClose={ close }
					onSave={ ( list, name ) => commit( list, name ).then( close ) }
					onAddGalleries={ ( list, name ) => {
						setPending( list );
						setPendingName( name );
						show( 'add', true );
					} }
					onEditGallery={ ( id, editUrl, list, name ) =>
						commit( list, name ).then( () => {
							close();
							openSaved( id, editUrl );
						} )
					}
				/>
			) }
		</AlbumSwitchContext.Provider>
	);

	return {
		openAdd: () => show( 'add', false ),
		openEdit: () => show( 'edit', false ),
		openReplace: ( ids ) => {
			setSamples( ( ids || [] ).map( Number ) );
			show( 'replace', false );
		},
		modals,
	};
}
