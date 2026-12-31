/**
 * Galleries & Albums — every reusable gallery and album, with its permanent
 * shortcode. ShapedGallery Pro's name for the screen (§26); it was "Saved Galleries"
 * until the screen held albums too.
 *
 * A dashboard route rather than a `WP_List_Table` screen: the design puts this table
 * inside the plugin's own chrome (header tabs, footer), which a list table cannot
 * render, and the row actions are REST calls the same screen already needs for
 * search and paging.
 *
 * **Two states, one screen.** Until the site has its first saved gallery there is no
 * table worth drawing, so the screen is the design's banner instead — the same card
 * the Dashboard uses, saying what a shortcode is for and offering the one action that
 * creates one. The moment a gallery exists the banner is gone for good and the
 * toolbar + table take the whole screen. `hasAny` — not `items.length` — is what
 * switches them: a search that matches nothing still has galleries behind it, and
 * answering that with "create your first gallery" would read as data loss. That case
 * is the table's own no-results row.
 *
 * Albums (§26) share the list: All · Galleries · Albums tabs filter it, each row says
 * which it is, and while rows are ticked the toolbar card becomes the selection bar —
 * Create Album for a selection of galleries, Pro's Add to Album shown locked beside
 * it, Duplicate and Delete for anything.
 *
 * **The Trash** — ShapedGallery Pro's, less what Pro adds from its page galleries
 * (the pages and albums a delete would leave empty). Delete moves a saved gallery or
 * album to the Trash, as every WordPress post goes, and says so with Undo — no
 * question first, since nothing is lost. The Trash is its own view (Trash link after
 * the tabs, `?sg_status=trash`): Restore, Delete Permanently and Empty Trash, the
 * last two asking first. Each trashed row says when WordPress deletes it for good on
 * its own, after `EMPTY_TRASH_DAYS`, with no one there to ask. A post trashed from
 * its own editor lands here with the same notice and Undo (`?sg_trashed=`, from
 * `GalleryEditor::list_target()`). On a site with the Trash off (`EMPTY_TRASH_DAYS`
 * 0) Delete is for good and asks.
 *
 * This component owns only screen state — selection, the pending confirmation, the
 * notice. The data lives in useGalleries(); the copy in `DashboardConfig::manage()`.
 */
import { Notice, Spinner } from '@wordpress/components';
import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Modal } from '@shaped-gallery/components';
import { PlusIcon } from '@shaped-gallery/icons';
import { useConfig } from '../../ConfigContext';
import DashBanner from '../../components/DashBanner';
import DashCard from '../../components/DashCard';
import CreateAlbum from './CreateAlbum';
import GalleryTable from './GalleryTable';
import SelectionBar from './SelectionBar';
import Toolbar from './Toolbar';
import TrashBar from './TrashBar';
import useGalleries, { trashedFromSearch, urlWithoutTrashed } from './useGalleries';
import { summarize, withoutAlbums } from './selection';

const CONFIRM_TITLE_ID = 'sp-shaped-gallery-manage-confirm-title';

/**
 * @return {JSX.Element} Page.
 */
export default function ManageGalleries() {
	const config = useConfig();
	const copy = config.manage || {};

	const {
		items,
		total,
		totalPages,
		page,
		search,
		kind,
		kinds,
		view,
		loading,
		error,
		busy,
		hasAny,
		setPage,
		setSearch,
		setKind,
		setView,
		duplicate,
		bulk,
		emptyTrash,
		rowsOf,
		createAlbum,
	} = useGalleries();

	const inTrash = 'trash' === view;
	// The Albums module (`Modules\Albums`). Off, the screen lists galleries only:
	// one All tab (the server already leaves albums out of rows and counts), Add New
	// is a gallery, and nothing offers to make an album.
	const albumsOn = false !== config.albumsEnabled;
	// Whether Delete goes to the Trash here (`EMPTY_TRASH_DAYS` above 0). A payload
	// that says nothing keeps core's default, the Trash on.
	const trashOn = false !== copy.trash?.enabled;
	const trashDays = Number( copy.trash?.days ?? 30 );

	const [ selected, setSelected ] = useState( () => new Set() );
	const [ confirm, setConfirm ] = useState( null );
	const [ notice, setNotice ] = useState( null );
	// The galleries a Create Album dialog was opened for, or null.
	const [ albumOf, setAlbumOf ] = useState( null );

	// A selection is a set of rows the user can see; a new page, search, tab or view
	// is a new set of rows, so carrying it over would act on galleries out of sight.
	useEffect( () => {
		setSelected( new Set() );
	}, [ page, search, kind, view ] );

	// A tab bookmarked or left open from before albums were switched off has no tab
	// to show any more; All is what the screen now is.
	useEffect( () => {
		if ( ! albumsOn && '' !== kind ) {
			setKind( '' );
		}
	}, [ albumsOn, kind, setKind ] );

	const summary = useMemo( () => summarize( items, selected ), [ items, selected ] );

	const bulkLabels = useMemo(
		() => Object.fromEntries( ( copy.bulkActions || [] ).map( ( action ) => [ action.value, action.label ] ) ),
		[ copy.bulkActions ]
	);

	// All counts both kinds; a search narrows the rows, never the tab counts. With
	// albums off All IS the galleries, so a Galleries tab would repeat it.
	const tabs = [
		{ id: '', label: __( 'All', 'easy-lightbox-wp' ), count: kinds.gallery + kinds.album },
		...( albumsOn
			? [
				{ id: 'gallery', label: __( 'Galleries', 'easy-lightbox-wp' ), count: kinds.gallery },
				{ id: 'album', label: __( 'Albums', 'easy-lightbox-wp' ), count: kinds.album },
			]
			: [] ),
	];

	const toggleRow = useCallback( ( id, checked ) => {
		setSelected( ( previous ) => {
			const next = new Set( previous );
			if ( checked ) {
				next.add( id );
			} else {
				next.delete( id );
			}
			return next;
		} );
	}, [] );

	const selectAll = useCallback(
		( checked ) => setSelected( checked ? new Set( items.map( ( item ) => item.id ) ) : new Set() ),
		[ items ]
	);

	const fail = useCallback( () => {
		setNotice( { status: 'error', msg: __( 'That action could not be completed.', 'easy-lightbox-wp' ) } );
	}, [] );

	const duplicateOne = useCallback(
		( gallery ) => {
			setNotice( null );
			duplicate( gallery.id )
				.then( () =>
					setNotice( {
						status: 'success',
						msg: copy.duplicatedLabel || __( 'Gallery duplicated.', 'easy-lightbox-wp' ),
					} )
				)
				.catch( fail );
		},
		[ duplicate, copy.duplicatedLabel, fail ]
	);

	// Take posts out of the Trash, back to where they were placed.
	const restore = useCallback(
		( ids, name = '' ) => {
			setNotice( null );
			return bulk( 'restore', ids )
				.then( ( response ) => {
					const done = Array.isArray( response?.done ) ? response.done.length : 0;
					if ( ! done ) {
						fail();
						return;
					}
					setSelected( new Set() );
					setNotice( {
						status: 'success',
						msg:
							1 === done && name
								? sprintf(
									/* translators: %s: gallery or album title. */
									__( '“%s” restored.', 'easy-lightbox-wp' ),
									name
								)
								: sprintf(
									/* translators: %d: number of items restored. */
									_n( '%d item restored.', '%d items restored.', done, 'easy-lightbox-wp' ),
									done
								),
					} );
				} )
				.catch( fail );
		},
		[ bulk, fail ]
	);

	// What a move to the Trash says: which went, and Undo. Where the Trash is off the
	// server deleted instead, and there is nothing to undo.
	const trashedNotice = useCallback(
		( ids, name, deleted ) => {
			if ( deleted ) {
				setNotice( {
					status: 'success',
					msg: copy.deletedLabel || __( 'Gallery deleted.', 'easy-lightbox-wp' ),
				} );
				return;
			}
			setNotice( {
				status: 'success',
				msg:
					1 === ids.length && name
						? sprintf(
							/* translators: %s: gallery or album title. */
							__( '“%s” moved to the Trash.', 'easy-lightbox-wp' ),
							name
						)
						: sprintf(
							/* translators: %d: number of items. */
							_n( '%d item moved to the Trash.', '%d items moved to the Trash.', ids.length, 'easy-lightbox-wp' ),
							ids.length
						),
				actions: [ { label: __( 'Undo', 'easy-lightbox-wp' ), onClick: () => restore( ids, name ) } ],
			} );
		},
		[ copy.deletedLabel, restore ]
	);

	const moveToTrash = useCallback(
		( ids, name = '' ) => {
			setNotice( null );
			bulk( 'trash', ids )
				.then( ( response ) => {
					const done = Array.isArray( response?.done ) ? response.done : [];
					if ( ! done.length ) {
						fail();
						return;
					}
					setSelected( new Set() );
					trashedNotice( done, name, !! response?.deleted );
				} )
				.catch( fail );
		},
		[ bulk, fail, trashedNotice ]
	);

	// A post trashed from its own editor lands here naming it (`?sg_trashed=`): say so,
	// with Undo, the notice core's own list would have shown. Read once, then dropped
	// from the URL so a reload does not repeat it.
	useEffect( () => {
		const ids = trashedFromSearch( window.location.search );
		if ( ! ids.length ) {
			return;
		}
		window.history.replaceState( window.history.state, '', urlWithoutTrashed( window.location.href ) );
		rowsOf( ids )
			.then( ( rows ) => {
				const trashed = rows.filter( ( row ) => 'trash' === row.status );
				if ( trashed.length ) {
					trashedNotice( trashed.map( ( row ) => Number( row.id ) ), 1 === trashed.length ? trashed[ 0 ].title : '', false );
				}
			} )
			.catch( () => {} );
		// Once, on arrival: the URL is the only input, and it is cleared above.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );

	// One post, for good — the Trash's Delete Permanently, or Delete where there is no Trash.
	const askPurge = useCallback(
		( gallery ) =>
			setConfirm( {
				kind: 'single',
				ids: [ gallery.id ],
				title:
					'album' === gallery.kind
						? __( 'Delete Album', 'easy-lightbox-wp' )
						: copy.confirmDeleteTitle || __( 'Delete Gallery', 'easy-lightbox-wp' ),
				message:
					'album' === gallery.kind
						? __(
							'Permanently delete this album? It will stop showing everywhere it is placed. Its galleries are not deleted. This cannot be undone.',
							'easy-lightbox-wp'
						)
						: copy.confirmDelete ||
						__(
							'Permanently delete this gallery? It will stop working everywhere its shortcode is used, and this cannot be undone.',
							'easy-lightbox-wp'
						),
			} ),
		[ copy.confirmDelete, copy.confirmDeleteTitle ]
	);

	// A row's Delete: to the Trash, with Undo — or for good, asking, with no Trash.
	const askDelete = useCallback(
		( gallery ) => ( trashOn ? moveToTrash( [ gallery.id ], gallery.title ) : askPurge( gallery ) ),
		[ trashOn, moveToTrash, askPurge ]
	);

	const askEmpty = useCallback(
		() =>
			setConfirm( {
				kind: 'empty',
				ids: [],
				title: __( 'Empty Trash', 'easy-lightbox-wp' ),
				message: sprintf(
					/* translators: %d: number of items in the Trash. */
					_n(
						'Permanently delete the %d item in the Trash? This cannot be undone.',
						'Permanently delete all %d items in the Trash? This cannot be undone.',
						kinds.trash,
						'easy-lightbox-wp'
					),
					kinds.trash
				),
			} ),
		[ kinds.trash ]
	);

	// The selection's actions act on the ticked rows, in listed order.
	const applyBulk = useCallback(
		( bulkAction ) => {
			setNotice( null );

			const ids = summary.ids;
			if ( ! bulkAction || 0 === ids.length ) {
				setNotice( {
					status: 'warning',
					msg: copy.noSelection || __( 'Select at least one gallery first.', 'easy-lightbox-wp' ),
				} );
				return;
			}

			if ( 'trash' === bulkAction ) {
				moveToTrash( ids );
				return;
			}

			if ( 'restore' === bulkAction ) {
				restore( ids );
				return;
			}

			if ( 'delete' === bulkAction ) {
				setConfirm( {
					kind: 'bulk',
					ids,
					title: __( 'Delete Permanently', 'easy-lightbox-wp' ),
					// The format string is PHP-sourced (falls back to an identical literal),
					// so the static placeholder check has nothing fixed to verify against.
					// eslint-disable-next-line @wordpress/valid-sprintf
					message: sprintf(
						copy.confirmBulkDelete ||
							/* translators: %d: number of selected galleries. */
							__(
								'Permanently delete %d selected galleries? They will stop working everywhere their shortcodes are used, and this cannot be undone.',
								'easy-lightbox-wp'
							),
						ids.length
					),
				} );
				return;
			}

			bulk( bulkAction, ids )
				.then( () => {
					setSelected( new Set() );
					setNotice( {
						status: 'success',
						msg: copy.duplicatedLabel || __( 'Gallery duplicated.', 'easy-lightbox-wp' ),
					} );
				} )
				.catch( fail );
		},
		[ summary.ids, bulk, copy.confirmBulkDelete, copy.noSelection, copy.duplicatedLabel, fail, moveToTrash, restore ]
	);

	const runConfirm = useCallback( () => {
		if ( ! confirm ) {
			return;
		}
		const pending = confirm;
		setConfirm( null );
		setNotice( null );

		if ( 'empty' === pending.kind ) {
			emptyTrash()
				.then( ( { deleted, failed } ) =>
					setNotice(
						failed
							? {
								status: 'warning',
								msg: sprintf(
									/* translators: 1: number of items deleted, 2: number of items that could not be deleted. */
									_n(
										'%1$d deleted permanently. %2$d item could not be deleted and is still in the Trash.',
										'%1$d deleted permanently. %2$d items could not be deleted and are still in the Trash.',
										failed,
										'easy-lightbox-wp'
									),
									deleted,
									failed
								),
							}
							: {
								status: 'success',
								msg: sprintf(
									/* translators: %d: number of items deleted. */
									_n( '%d item deleted permanently.', '%d items deleted permanently.', deleted, 'easy-lightbox-wp' ),
									deleted
								),
							}
					)
				)
				.catch( fail );
			return;
		}

		bulk( 'delete', pending.ids )
			.then( ( response ) => {
				const done = Array.isArray( response?.done ) ? response.done.length : 0;
				if ( ! done ) {
					fail();
					return;
				}
				setSelected( new Set() );
				setNotice( {
					status: 'success',
					msg:
						1 === done
							? copy.deletedLabel || __( 'Gallery deleted.', 'easy-lightbox-wp' )
							: sprintf(
								/* translators: %d: number of items deleted. */
								_n( '%d item deleted permanently.', '%d items deleted permanently.', done, 'easy-lightbox-wp' ),
								done
							),
				} );
			} )
			.catch( fail );
	}, [ confirm, bulk, emptyTrash, copy.deletedLabel, fail ] );

	return (
		<div className="sp-shaped-gallery-dash-page sp-shaped-gallery-manage">
			<h1 className="sp-shaped-gallery-dash-sr">
				{ copy.title || __( 'Galleries & Albums', 'easy-lightbox-wp' ) }
			</h1>

			{ /* Notice is not a live region on its own — announce action results. */ }
			<div role="status" aria-live="polite">
				{ notice && (
					<Notice status={ notice.status } actions={ notice.actions } onRemove={ () => setNotice( null ) }>
						{ notice.msg }
					</Notice>
				) }
			</div>

			{ /*
			 * The first load is the only one with neither branch to fall back on:
			 * afterwards `hasAny` is settled and the table owns its own spinner. Showing
			 * the banner first and yanking it away once the count arrives would be worse
			 * than one beat of "loading".
			 */ }
			{ loading && ! hasAny && (
				<DashCard className="sp-shaped-gallery-manage__list">
					<div className="sp-shaped-gallery-manage__state" role="status">
						<Spinner />
						<span>
							{ copy.loadingLabel || __( 'Loading galleries…', 'easy-lightbox-wp' ) }
						</span>
					</div>
				</DashCard>
			) }

			{ ! loading && ! error && ! hasAny && (
				<DashBanner
					heading={
						copy.banner?.heading ||
						__( 'Create Reusable Saved Galleries', 'easy-lightbox-wp' )
					}
					description={ copy.banner?.description }
					artUrl={ copy.banner?.artUrl }
					artAlt={ copy.banner?.artAlt }
				>
					{ config.urls?.createGallery && (
						<a
							className="sp-shaped-gallery-dash-cta sp-shaped-gallery-dash-cta--primary"
							href={ config.urls.createGallery }
						>
							<span className="sp-shaped-gallery-dash-cta__icon" aria-hidden="true">
								<PlusIcon />
							</span>
							{ copy.banner?.ctaLabel ||
								__( 'Create a Saved Gallery', 'easy-lightbox-wp' ) }
						</a>
					) }
				</DashBanner>
			) }

			{ hasAny && (
				<>
					<DashCard className="sp-shaped-gallery-manage__bar">
						{ selected.size > 0 && (
							<SelectionBar
								summary={ albumsOn ? summary : { ...summary, canAlbum: false } }
								labels={ bulkLabels }
								onBulk={ applyBulk }
								onCreateAlbum={ () => setAlbumOf( summary.ids ) }
								onDeselectAlbums={ () => setSelected( withoutAlbums( items, selected ) ) }
								onClear={ () => setSelected( new Set() ) }
								busy={ busy }
								inTrash={ inTrash }
								trashOn={ trashOn }
							/>
						) }
						{ ! selected.size && inTrash && (
							<TrashBar
								count={ kinds.trash }
								days={ trashDays }
								onBack={ () => setView( 'list' ) }
								onEmpty={ askEmpty }
								busy={ busy }
							/>
						) }
						{ ! selected.size && ! inTrash && (
							<Toolbar
								copy={ copy }
								tabs={ tabs }
								kind={ kind }
								onKind={ setKind }
								urls={ config.urls || {} }
								search={ search }
								onSearch={ setSearch }
								trashCount={ trashOn ? kinds.trash : 0 }
								onTrash={ () => setView( 'trash' ) }
							/>
						) }
					</DashCard>

					<DashCard className="sp-shaped-gallery-manage__list">
						<GalleryTable
							items={ items }
							copy={ copy }
							search={ search }
							selected={ selected }
							onSelect={ toggleRow }
							onSelectAll={ selectAll }
							onDuplicate={ duplicateOne }
							onDelete={ askDelete }
							loading={ loading }
							error={ error }
							busy={ busy }
							page={ page }
							totalPages={ totalPages }
							total={ total }
							onPage={ setPage }
							inTrash={ inTrash }
							trashOn={ trashOn }
							onRestore={ ( gallery ) => restore( [ gallery.id ], gallery.title ) }
							onPurge={ askPurge }
						/>
					</DashCard>
				</>
			) }

			{ /*
			 * The load itself can fail before `hasAny` is known, and the banner is not
			 * the right answer to "the request broke" — so the error keeps its own
			 * branch, on the same card the table would have used.
			 */ }
			{ error && ! hasAny && (
				<DashCard className="sp-shaped-gallery-manage__list">
					<div
						className="sp-shaped-gallery-manage__state sp-shaped-gallery-manage__state--error"
						role="alert"
					>
						{ copy.errorLabel ||
							__( 'Could not load galleries. Please reload the page.', 'easy-lightbox-wp' ) }
					</div>
				</DashCard>
			) }

			{ albumOf && (
				<CreateAlbum
					galleries={ albumOf }
					create={ ( args ) =>
						createAlbum( args ).then( ( response ) => {
							setSelected( new Set() );
							return response;
						} )
					}
					onClose={ () => setAlbumOf( null ) }
				/>
			) }

			<Modal
				opened={ !! confirm }
				onClose={ () => setConfirm( null ) }
				className="sp-shaped-gallery-manage-confirm"
				labelledBy={ CONFIRM_TITLE_ID }
			>
				<h2 id={ CONFIRM_TITLE_ID } className="sp-shaped-gallery-manage-confirm__title">
					{ confirm?.title }
				</h2>
				<p className="sp-shaped-gallery-manage-confirm__text">{ confirm?.message }</p>
				<div className="sp-shaped-gallery-manage-confirm__actions">
					<button
						type="button"
						className="sp-shaped-gallery-manage-confirm__cancel"
						onClick={ () => setConfirm( null ) }
					>
						{ __( 'Cancel', 'easy-lightbox-wp' ) }
					</button>
					{ /* Names the actual, permanent consequence — not a repeat of the title. */ }
					<button
						type="button"
						className="sp-shaped-gallery-manage-confirm__confirm"
						onClick={ runConfirm }
					>
						{ 'empty' === confirm?.kind
							? __( 'Empty Trash', 'easy-lightbox-wp' )
							: __( 'Delete Permanently', 'easy-lightbox-wp' ) }
					</button>
				</div>
			</Modal>
		</div>
	);
}
