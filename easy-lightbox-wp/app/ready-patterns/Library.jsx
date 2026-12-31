/**
 * Ready Patterns — the library modal.
 *
 * Built on the shared `Modal` (§6.7: it owns Escape, the focus trap, focus
 * restore and the scroll lock, and extending it beats hand-rolling an overlay —
 * which is what the Real Testimonials library this is modelled on does). The
 * preview drawer stacks on top and intercepts Escape on the capture phase so one
 * keypress never closes both.
 *
 * All filtering is client-side over the hardened manifest; the only server
 * conversations live in `usePatternLibrary` and `useShowcases`.
 *
 * Two lists, one modal. The header switches between **Patterns** and **Album
 * Demos** (demo pages for the album feature). An album demo is built from
 * galleries saved on the serving site, so its **Insert** saves copies of them
 * here and an album of them in the demo's design (`useShowcases#insertAlbum`) —
 * for an administrator; anyone else gets **Use style**, an empty album in the
 * demo's design (`useShowcases#insert`). It browses exactly like a pattern: the
 * same sidebar (tier, search, Layout Type — the album's own Album Layout — and
 * Category Type), the same grid and the same preview drawer, each told only what
 * the kind does differently. Switching kind resets
 * the filters, because a category picked in one list need not exist in the
 * other, and an active facet with no row of its own would empty the grid with
 * nothing on screen saying why.
 */
import { __, sprintf, _n } from '@wordpress/i18n';
import { useInstanceId } from '@wordpress/compose';
import { useCallback, useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { Modal } from '@shaped-gallery/components';
import { Icon } from '@wordpress/icons';
import { GalleryTabIcon, photosIcon, ShapedLogoMark } from '@shaped-gallery/icons';
import ErrorBoundary from './ErrorBoundary';
import PatternGrid from './PatternGrid';
import PreviewDrawer from './PreviewDrawer';
import Sidebar from './Sidebar';
import Toolbar from './Toolbar';
import usePatternLibrary from './usePatternLibrary';
import useShowcases from './useShowcases';
import { albumsEnabled } from '../blocks/gallery/album/kinds';
import { KIND, SORT } from './constants';
import { stepIndex, visiblePatterns } from './list';
import { isLocked } from './tier';
import './editor.scss';

/**
 * @param {Object}   props
 * @param {Function} props.onClose         Close the library.
 * @param {string}   [props.initialLayout] Layout slug to preselect — the block
 *                                         toolbar passes the gallery's own, so
 *                                         the library opens on relevant work.
 * @return {JSX.Element} Library.
 */
export default function Library( { onClose, initialLayout = 'all' } ) {
	const {
		patterns,
		layouts,
		categories,
		favorites,
		isLoading,
		isRefreshing,
		insertingId,
		error,
		refresh,
		insert,
		toggleFavorite,
		dismissError,
	} = usePatternLibrary();

	const [ kind, setKind ] = useState( KIND.PATTERNS );
	const isShowcases = KIND.SHOWCASES === kind;
	// Loaded with the library, not on the Album tab's first click, so that tab shows
	// its count from the start, as the Gallery tab does.
	const showcases = useShowcases( albumsEnabled() );

	// The tab row's focus targets (roving tabindex) and the ids that tie each tab
	// to the panel it controls.
	const tabRefs = useRef( [] );
	const instanceId = useInstanceId( Library, 'sp-shaped-patterns' );
	const panelId = `${ instanceId }-panel`;

	/*
	 * Whether the grid has scrolled under its pinned toolbar — what draws the
	 * toolbar's hairline shadow. Read from the toolbar's own position rather than
	 * from scrollTop alone: on a phone the whole body scrolls, and the toolbar only
	 * pins once the sidebar above it has gone by.
	 */
	const bodyRef = useRef( null );
	const [ scrolled, setScrolled ] = useState( false );
	useEffect( () => {
		const body = bodyRef.current;
		if ( ! body ) {
			return undefined;
		}
		// Scroll events do not bubble, so one capturing listener on the body hears
		// whichever box scrolls: the grid column on a desktop, the body on a phone.
		const onScroll = ( event ) => {
			const scroller = event.target;
			const bar = body.querySelector( '.sp-shaped-patterns__toolbar' );
			// The desktop sidebar scrolls on its own; it never moves the toolbar.
			if ( ! bar || ! scroller?.contains?.( bar ) ) {
				return;
			}
			setScrolled(
				scroller.scrollTop > 0 &&
					bar.getBoundingClientRect().top - scroller.getBoundingClientRect().top < 1
			);
		};
		body.addEventListener( 'scroll', onScroll, { capture: true, passive: true } );
		return () => body.removeEventListener( 'scroll', onScroll, { capture: true } );
	}, [] );

	const [ tier, setTier ] = useState( 'all' );
	const [ search, setSearch ] = useState( '' );
	const [ layout, setLayout ] = useState( initialLayout || 'all' );
	const [ category, setCategory ] = useState( 'all' );
	const [ favoritesOnly, setFavoritesOnly ] = useState( false );
	const [ sort, setSort ] = useState( SORT.DEFAULT );
	const [ columns, setColumns ] = useState( '3' );
	/*
	 * The preview holds an ID, not the row. The footer's Prev / Next steps through
	 * the VISIBLE list, so the drawer's position has to be looked up in that list
	 * anyway — and an id survives a Refresh replacing every object in the manifest,
	 * which a captured row would not.
	 */
	const [ previewId, setPreviewId ] = useState( null );

	const items = isShowcases ? showcases.showcases : patterns;
	const activeCategories = isShowcases ? showcases.categories : categories;
	const activeError = isShowcases ? showcases.error : error;

	const switchKind = useCallback(
		( next ) => {
			if ( next === kind ) {
				return;
			}
			setKind( next );
			// A section opens at its top, not wherever the last one was scrolled to.
			const body = bodyRef.current;
			if ( body ) {
				body.scrollTop = 0;
				const main = body.querySelector( '.sp-shaped-patterns__main' );
				if ( main ) {
					main.scrollTop = 0;
				}
			}
			setScrolled( false );
			setTier( 'all' );
			setSearch( '' );
			setLayout( 'all' );
			setCategory( 'all' );
			setFavoritesOnly( false );
			setSort( SORT.DEFAULT );
			setPreviewId( null );
		},
		[ kind ]
	);

	const total = items.length;
	const proCount = useMemo( () => items.filter( ( item ) => item.pro ).length, [ items ] );
	/*
	 * Patterns and Album Demos share one favourites list — both are posts on the
	 * same provider site, so their ids never collide — and each tab counts only
	 * its own, so the heart's number always matches what the filter will show.
	 */
	const favoriteCount = useMemo(
		() => items.filter( ( item ) => favorites.includes( String( item.ID ) ) ).length,
		[ items, favorites ]
	);

	/*
	 * One filtered, sorted list, computed here and handed to both consumers: the
	 * grid draws it, and the preview footer steps through it. Two passes would let
	 * Next walk into a pattern the active facets exclude (§18).
	 */
	const visible = useMemo(
		() =>
			visiblePatterns( items, {
				search,
				tier,
				layout,
				category,
				favoritesOnly,
				favorites,
				sort,
			} ),
		[ items, search, tier, layout, category, favoritesOnly, favorites, sort ]
	);

	const previewIndex = useMemo(
		() => ( null === previewId ? -1 : visible.findIndex( ( item ) => item.ID === previewId ) ),
		[ visible, previewId ]
	);
	const preview = 0 <= previewIndex ? visible[ previewIndex ] : null;

	const handlePreview = useCallback( ( item ) => setPreviewId( item.ID ), [] );

	const step = useCallback(
		( delta ) => {
			const next = stepIndex( previewIndex, delta, visible.length );
			if ( 0 <= next ) {
				setPreviewId( visible[ next ].ID );
			}
		},
		[ previewIndex, visible ]
	);

	/*
	 * Stable identities: the drawer binds its arrow-key shortcut to `document`,
	 * and a fresh callback every render would tear that listener down and rebuild
	 * it every render.
	 */
	const closePreview = useCallback( () => setPreviewId( null ), [] );
	const handlePrev = useCallback( () => step( -1 ), [ step ] );
	const handleNext = useCallback( () => step( 1 ), [ step ] );

	/*
	 * Album Demos browse by their own Album Layouts (Grid, Metro, Masonry…), as patterns do by
	 * Layout Type. A provider older than that sends none, and an empty list is what
	 * makes the Sidebar leave the group out.
	 */
	const activeLayouts = isShowcases ? showcases.layouts : layouts;
	const layoutOptions = useMemo(
		() =>
			isShowcases && ! activeLayouts.length
				? []
				: [
						{ label: __( 'All layouts', 'easy-lightbox-wp' ), value: 'all', count: total },
						...activeLayouts.map( ( entry ) => ( {
							label: entry.label,
							value: entry.value,
							count: entry.count,
						} ) ),
				  ],
		[ isShowcases, activeLayouts, total ]
	);

	const categoryOptions = useMemo(
		() => [
			{ label: __( 'All categories', 'easy-lightbox-wp' ), value: 'all', count: total },
			...activeCategories.map( ( entry ) => ( {
				label: entry.label,
				value: String( entry.value ),
				count: entry.count,
			} ) ),
		],
		[ activeCategories, total ]
	);

	const handleInsert = useCallback(
		( pattern ) => {
			/*
			 * Belt to the server's braces. Nothing in the UI offers Insert for a
			 * premium pattern in this build ({@see ./tier.js}), but a Refresh can
			 * flip a row's `pro` flag between the render and the click — and the
			 * import would then come back refused, which reads as a broken button
			 * rather than as a paywall.
			 */
			if ( isLocked( pattern ) ) {
				return;
			}

			// The modal closes only once the blocks are actually in the canvas, so a
			// failed import still has somewhere to report itself.
			insert( pattern.ID, onClose );
		},
		[ insert, onClose ]
	);

	const showcaseInsert = showcases.insert;
	const showcaseInsertAlbum = showcases.insertAlbum;
	// The same belt as `handleInsert`'s: a premium demo is locked in this build.
	const handleUseStyle = useCallback(
		( demo ) => ! isLocked( demo ) && showcaseInsert( demo.ID, onClose ),
		[ showcaseInsert, onClose ]
	);
	const handleInsertAlbum = useCallback(
		( demo ) => ! isLocked( demo ) && showcaseInsertAlbum( demo.ID, onClose ),
		[ showcaseInsertAlbum, onClose ]
	);

	// Inserting a demo's album creates posts, which only an administrator may; the
	// server enforces it, this only decides which action is offered.
	const canImportAlbums = !! window.shaped_gallery_data?.canImportAlbums;
	let demoInsert = handleUseStyle;
	if ( canImportAlbums ) {
		demoInsert = handleInsertAlbum;
	}
	const demoInsertLabel = canImportAlbums
		? __( 'Insert', 'easy-lightbox-wp' )
		: __( 'Use style', 'easy-lightbox-wp' );
	const activeInsertingId = isShowcases ? showcases.insertingId : insertingId;

	const countLabel = isShowcases
		? sprintf(
				/* translators: %d: number of album demos currently shown. */
				_n( '%d album demo', '%d album demos', visible.length, 'easy-lightbox-wp' ),
				visible.length
		  )
		: sprintf(
				/* translators: %d: number of patterns currently shown. */
				_n( '%d pattern', '%d patterns', visible.length, 'easy-lightbox-wp' ),
				visible.length
		  );

	/*
	 * Album Demos are albums, so the Album tab goes with the Albums module
	 * (`Modules\Albums`; its routes refuse too). One tab left is no choice to make,
	 * so the tab row is not drawn at all — a lone selected tab would read as a
	 * control that does nothing.
	 *
	 * Each tab shows its section's size once that is known: patterns as soon as the
	 * manifest is in, Album Demos once their first load (made when the tab is first
	 * opened) settles. Until then there is no badge rather than a misleading 0.
	 */
	const kinds = [
		{
			value: KIND.PATTERNS,
			label: __( 'Gallery', 'easy-lightbox-wp' ),
			icon: <GalleryTabIcon />,
			count: isLoading ? null : patterns.length,
		},
		...( albumsEnabled()
			? [
					{
						value: KIND.SHOWCASES,
						label: __( 'Album', 'easy-lightbox-wp' ),
						// The album screens' own gallery glyph — a photo with a second print
						// behind it — so the tab matches what those screens already show.
						icon: <Icon icon={ photosIcon } size={ 20 } />,
						count: showcases.isLoading ? null : showcases.showcases.length,
					},
			  ]
			: [] ),
	];
	const hasTabs = kinds.length > 1;
	const tabId = ( value ) => `${ instanceId }-tab-${ value }`;

	/**
	 * Arrow keys, Home and End move between the tabs and select as they go (the
	 * WAI-ARIA tabs pattern with automatic activation): the row is one Tab stop, and
	 * switching is cheap — Album Demos load once and are kept.
	 *
	 * @param {KeyboardEvent} event Key event from a tab.
	 */
	const handleTabKey = ( event ) => {
		const current = kinds.findIndex( ( option ) => option.value === kind );
		const last = kinds.length - 1;
		const target = {
			ArrowRight: current === last ? 0 : current + 1,
			ArrowLeft: 0 === current ? last : current - 1,
			Home: 0,
			End: last,
		}[ event.key ];
		if ( undefined === target ) {
			return;
		}
		event.preventDefault();
		switchKind( kinds[ target ].value );
		tabRefs.current[ target ]?.focus();
	};

	return (
		<Modal
			opened
			onClose={ onClose }
			className="sp-shaped-patterns"
			label={ __( 'Ready Patterns Library', 'easy-lightbox-wp' ) }
		>
			<ErrorBoundary onRetry={ refresh }>
				{ /*
				   The close control is the shared Modal's own (§6.7 — it owns Escape,
				   the focus trap and focus restore). It is absolutely positioned, and
				   `editor.scss` parks it at the end of the title row rather than
				   drawing a second X beside it.

				   Gallery and Album are the library's two sections, so they are real
				   tabs on a row of their own under the title, not a toggle squeezed
				   between the title and the close.
				 */ }
				<header className="sp-shaped-patterns__header">
					<div className="sp-shaped-patterns__brand">
						<ShapedLogoMark />
						<h2 className="sp-shaped-patterns__title">
							{ __( 'Ready Patterns Library', 'easy-lightbox-wp' ) }
						</h2>
					</div>
					{ hasTabs && (
						<div
							className="sp-shaped-patterns__tabs"
							role="tablist"
							aria-label={ __( 'What to browse', 'easy-lightbox-wp' ) }
						>
							{ kinds.map( ( option, index ) => {
								const selected = option.value === kind;
								return (
									<button
										key={ option.value }
										ref={ ( node ) => {
											tabRefs.current[ index ] = node;
										} }
										id={ tabId( option.value ) }
										type="button"
										role="tab"
										aria-selected={ selected }
										aria-controls={ panelId }
										tabIndex={ selected ? 0 : -1 }
										className={ `sp-shaped-patterns__tab${ selected ? ' is-active' : '' }` }
										onClick={ () => switchKind( option.value ) }
										onKeyDown={ handleTabKey }
									>
										{ option.icon }
										<span className="sp-shaped-patterns__tab-label">{ option.label }</span>
										{ null !== option.count && (
											<span className="sp-shaped-patterns__tab-count" aria-hidden="true">
												{ option.count }
											</span>
										) }
									</button>
								);
							} ) }
						</div>
					) }
				</header>

				{ !! activeError && (
					<div className="sp-shaped-patterns__error" role="alert">
						<span>{ activeError }</span>
						<button
							type="button"
							onClick={ isShowcases ? showcases.dismissError : dismissError }
						>
							{ __( 'Dismiss', 'easy-lightbox-wp' ) }
						</button>
					</div>
				) }

				<div
					ref={ bodyRef }
					className={ `sp-shaped-patterns__body${ scrolled ? ' is-scrolled' : '' }` }
					{ ...( hasTabs
						? { role: 'tabpanel', id: panelId, 'aria-labelledby': tabId( kind ) }
						: {} ) }
				>
					<Sidebar
						tier={ tier }
						onTierChange={ setTier }
						tierCounts={ { all: total, free: total - proCount, pro: proCount } }
						search={ search }
						onSearchChange={ setSearch }
						layout={ layout }
						onLayoutChange={ setLayout }
						layoutOptions={ layoutOptions }
						category={ category }
						onCategoryChange={ setCategory }
						categoryOptions={ categoryOptions }
						searchLabel={
							isShowcases ? __( 'Search album demos', 'easy-lightbox-wp' ) : undefined
						}
					/>

					<div className="sp-shaped-patterns__main">
						<Toolbar
							sort={ sort }
							onSortChange={ setSort }
							columns={ columns }
							onColumnsChange={ setColumns }
							resultCount={ countLabel }
							favoritesCount={ favoriteCount }
							showFavoritesOnly={ favoritesOnly }
							onToggleFavorites={ () => setFavoritesOnly( ( value ) => ! value ) }
							onRefresh={ isShowcases ? showcases.refresh : refresh }
							isRefreshing={ isShowcases ? showcases.isRefreshing : isRefreshing }
							canSort={ ! isShowcases }
						/>

						<PatternGrid
							patterns={ visible }
							columns={ columns }
							favoritesOnly={ favoritesOnly }
							favorites={ favorites }
							isLoading={ isShowcases ? showcases.isLoading : isLoading }
							insertingId={ activeInsertingId }
							onInsert={ isShowcases ? demoInsert : handleInsert }
							insertLabel={ isShowcases ? demoInsertLabel : undefined }
							onPreview={ handlePreview }
							onToggleFavorite={ toggleFavorite }
							stacked={ isShowcases }
							emptyTitle={
								isShowcases
									? __( 'No album demos to show.', 'easy-lightbox-wp' )
									: undefined
							}
							emptyBody={
								isShowcases
									? __(
											'Try a different category or search term, or check back later.',
											'easy-lightbox-wp'
									  )
									: undefined
							}
						/>
					</div>
				</div>

				{ preview && (
					<PreviewDrawer
						pattern={ preview }
						kind={ kind }
						onClose={ closePreview }
						onInsert={ isShowcases ? demoInsert : handleInsert }
						insertLabel={ isShowcases ? demoInsertLabel : undefined }
						isInserting={ activeInsertingId === preview.ID }
						index={ previewIndex }
						total={ visible.length }
						onPrev={ handlePrev }
						onNext={ handleNext }
					/>
				) }
			</ErrorBoundary>
		</Modal>
	);
}
