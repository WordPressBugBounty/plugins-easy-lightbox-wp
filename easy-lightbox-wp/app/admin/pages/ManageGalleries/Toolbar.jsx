/**
 * Galleries & Albums toolbar — the All · Galleries · Albums tabs, the Trash after them
 * while it holds anything, search, and Add New.
 *
 * The tabs (§26) are ShapedGallery Pro's: one list, filtered by kind on the server
 * (`/galleries?kind=`), each tab with its own count. Add New names what the tab holds
 * — Add New Gallery, Add New Album — and on All opens a small menu offering both,
 * each the native new-post screen (an album is a new `shaped_gallery` post opened as
 * one, `GalleryEditor::new_album_url()`).
 *
 * The Trash is the screen's own view (Pro's): a button beside the tabs, counting what
 * it holds, that swaps this bar for the Trash's (`TrashBar`). While rows are ticked
 * the selection bar takes this card's place (`SelectionBar`).
 *
 * The search box is debounced rather than submit-only: the design has no submit
 * control next to it, and a field that looks live but is not reads as broken. The
 * debounce is what keeps that from being one request per keystroke.
 */
import { Dropdown, NavigableMenu } from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, chevronDown, image as imageIcon } from '@wordpress/icons';
import { AlbumIcon, PlusIcon, TrashIcon } from '@shaped-gallery/icons';

const SEARCH_DELAY = 400;

/**
 * The primary Add New control: a link on a kind's tab, a menu on All.
 *
 * @param {Object} props
 * @param {string} props.kind Active tab ('' for All).
 * @param {Object} props.urls `{ createGallery, createAlbum }`.
 * @return {JSX.Element} Control.
 */
function AddNew( { kind, urls } ) {
	const buttonRef = useRef( null );
	const [ width, setWidth ] = useState( 0 );

	/*
	 * The menu opens exactly as wide as its button, right edges aligned, as Pro's
	 * does. The popover renders outside the toolbar, so no stylesheet can know the
	 * button's width: it is measured on open, which also follows a translated label
	 * or a resized window. The stylesheet lets the content fill that width rather
	 * than shrink to its own (`.sp-shaped-gallery-manage__popover--add-new`).
	 */
	const measure = ( willOpen ) => {
		if ( willOpen && buttonRef.current ) {
			setWidth( buttonRef.current.offsetWidth );
		}
	};

	const icon = (
		<span className="sp-shaped-gallery-dash-cta__icon" aria-hidden="true">
			<PlusIcon />
		</span>
	);

	// No Add New Album URL means the Albums module is off: every tab adds a gallery.
	const album = 'album' === kind && !! urls.createAlbum;
	if ( 'gallery' === kind || 'album' === kind || ! urls.createAlbum ) {
		return (
			<a
				className="sp-shaped-gallery-dash-cta sp-shaped-gallery-dash-cta--primary"
				href={ album ? urls.createAlbum : urls.createGallery }
			>
				{ icon }
				{ album ? __( 'Add New Album', 'easy-lightbox-wp' ) : __( 'Add New Gallery', 'easy-lightbox-wp' ) }
			</a>
		);
	}

	const label = __( 'Add New', 'easy-lightbox-wp' );

	return (
		<Dropdown
			contentClassName="sp-shaped-gallery-manage__popover sp-shaped-gallery-manage__popover--add-new"
			popoverProps={ {
				placement: 'bottom-end',
				offset: 6,
				style: width ? { minWidth: width } : undefined,
			} }
			onToggle={ measure }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<button
					ref={ buttonRef }
					type="button"
					className="sp-shaped-gallery-dash-cta sp-shaped-gallery-dash-cta--primary"
					aria-haspopup="menu"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					{ icon }
					{ label }
					<span className="sp-shaped-gallery-manage__caret" aria-hidden="true">
						<Icon icon={ chevronDown } size={ 18 } />
					</span>
				</button>
			) }
			renderContent={ () => (
				<NavigableMenu className="sp-shaped-gallery-manage__menu" aria-label={ label }>
					<a role="menuitem" className="sp-shaped-gallery-manage__menu-item" href={ urls.createGallery }>
						<Icon icon={ imageIcon } size={ 20 } />
						<span className="sp-shaped-gallery-manage__menu-label">{ __( 'Gallery', 'easy-lightbox-wp' ) }</span>
					</a>
					<a role="menuitem" className="sp-shaped-gallery-manage__menu-item" href={ urls.createAlbum }>
						<AlbumIcon size={ 20 } />
						<span className="sp-shaped-gallery-manage__menu-label">{ __( 'Album', 'easy-lightbox-wp' ) }</span>
					</a>
				</NavigableMenu>
			) }
		/>
	);
}

/**
 * @param {Object}   props
 * @param {Object}   props.copy       Localized manage-screen copy.
 * @param {Array}    props.tabs       `[ { id, label, count } ]`, `id` '' for All.
 * @param {string}   props.kind       Active tab id.
 * @param {Function} props.onKind     Tab change handler.
 * @param {Object}   props.urls       `{ createGallery, createAlbum }`.
 * @param {string}   props.search     Active search term.
 * @param {Function} props.onSearch   Search change handler (debounced by this component).
 * @param {number}   props.trashCount Items in the Trash (0 hides the button, as does a
 *                                    site with the Trash off).
 * @param {Function} props.onTrash    Open the Trash.
 * @return {JSX.Element} Toolbar.
 */
export default function Toolbar( { copy, tabs, kind, onKind, urls = {}, search, onSearch, trashCount = 0, onTrash } ) {
	const [ term, setTerm ] = useState( search );

	// One timer per keystroke burst: the effect only fires while the typed term is
	// ahead of the committed one, so committing it ends the cycle instead of looping.
	useEffect( () => {
		if ( term === search ) {
			return undefined;
		}
		const timer = setTimeout( () => onSearch( term ), SEARCH_DELAY );

		return () => clearTimeout( timer );
	}, [ term, search, onSearch ] );

	return (
		<div className="sp-shaped-gallery-manage__toolbar">
			<div className="sp-shaped-gallery-manage__toolbar-start">
				{ /* One tab is no choice — with albums off the screen has only All — so
				   the tab group is drawn only when there are tabs to choose between. */ }
				{ tabs.length > 1 && (
					<div className="sp-shaped-gallery-manage__tabs" role="tablist" aria-label={ __( 'Show', 'easy-lightbox-wp' ) }>
						{ tabs.map( ( tab ) => (
							<button
								key={ tab.id || 'all' }
								type="button"
								role="tab"
								aria-selected={ kind === tab.id }
								className={ `sp-shaped-gallery-manage__tab${ kind === tab.id ? ' is-active' : '' }` }
								onClick={ () => onKind( tab.id ) }
							>
								{ tab.label }
								<span className="sp-shaped-gallery-manage__tab-count">{ tab.count }</span>
							</button>
						) ) }
					</div>
				) }

				{ trashCount > 0 && onTrash && (
					<button
						type="button"
						className="sp-shaped-gallery-manage__trashlink"
						onClick={ onTrash }
						aria-label={ sprintf(
							/* translators: %d: number of items in the Trash. */
							_n( 'Trash, %d item', 'Trash, %d items', trashCount, 'easy-lightbox-wp' ),
							trashCount
						) }
					>
						<TrashIcon />
						{ __( 'Trash', 'easy-lightbox-wp' ) }
						<span className="sp-shaped-gallery-manage__tab-count">{ trashCount }</span>
					</button>
				) }

				<label className="sp-shaped-gallery-sr-only" htmlFor="sp-shaped-gallery-manage-search">
					{ copy.searchLabel || __( 'Search galleries', 'easy-lightbox-wp' ) }
				</label>
				<input
					id="sp-shaped-gallery-manage-search"
					type="search"
					className="sp-shaped-gallery-manage__search"
					placeholder={ copy.searchPlaceholder || __( 'Search..', 'easy-lightbox-wp' ) }
					value={ term }
					onChange={ ( event ) => setTerm( event.target.value ) }
				/>
			</div>

			<AddNew kind={ kind } urls={ urls } />
		</div>
	);
}
