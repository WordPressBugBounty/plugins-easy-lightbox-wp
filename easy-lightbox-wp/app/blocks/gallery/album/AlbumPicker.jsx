/**
 * "Use a Saved Album" — choose one of the site's saved albums to place here.
 *
 * The list is its own export too: a placement's sidebar opens it inside its "More
 * album actions" menu (Replace Album…), in place of the menu, rather than in a
 * second popover of its own.
 */
import { Dropdown, Spinner } from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { listSaved } from './api';

/**
 * The list inside the dropdown; loads when opened.
 *
 * @param {Object}   props
 * @param {Function} props.onSelect       `( id ) => void`.
 * @param {number}   [props.exclude]      An album id not to offer (the one already placed).
 * @param {boolean}  [props.focusOnMount] Focus the search on opening: shown in place of
 *                                        a menu, the item that had focus is gone.
 * @return {JSX.Element} List.
 */
export function AlbumList( { onSelect, exclude = 0, focusOnMount = false } ) {
	const [ state, setState ] = useState( { loading: true, error: false, items: [] } );
	const [ search, setSearch ] = useState( '' );
	const searchRef = useRef( null );

	useEffect( () => {
		if ( focusOnMount ) {
			searchRef.current?.focus();
		}
	}, [ focusOnMount ] );

	useEffect( () => {
		let live = true;
		const timer = setTimeout( () => {
			listSaved( { kind: 'album', search: search.trim() } )
				.then( ( response ) => live && setState( { loading: false, error: false, items: response?.items || [] } ) )
				.catch( () => live && setState( { loading: false, error: true, items: [] } ) );
		}, 200 );
		return () => {
			live = false;
			clearTimeout( timer );
		};
	}, [ search ] );

	const items = state.items.filter( ( item ) => Number( item.id ) !== Number( exclude ) );

	return (
		<div className="sp-shaped-album-picker">
			<input
				ref={ searchRef }
				type="search"
				className="sp-shaped-album-picker__search"
				value={ search }
				placeholder={ __( 'Search albums', 'easy-lightbox-wp' ) }
				aria-label={ __( 'Search albums', 'easy-lightbox-wp' ) }
				onChange={ ( event ) => setSearch( event.target.value ) }
			/>
			{ state.loading && <Spinner /> }
			{ state.error && <p className="sp-shaped-album-picker__empty">{ __( 'Albums could not be loaded.', 'easy-lightbox-wp' ) }</p> }
			{ ! state.loading && ! state.error && ! items.length && (
				<p className="sp-shaped-album-picker__empty">{ __( 'No saved albums yet.', 'easy-lightbox-wp' ) }</p>
			) }
			<ul className="sp-shaped-album-picker__list">
				{ items.map( ( item ) => (
					<li key={ item.id }>
						<button type="button" className="sp-shaped-album-picker__item" onClick={ () => onSelect( Number( item.id ) ) }>
							<span className="sp-shaped-album-picker__cover">
								{ item.cover?.url ? <img src={ item.cover.url } alt="" loading="lazy" /> : null }
							</span>
							<span className="sp-shaped-album-picker__text">
								<span className="sp-shaped-album-picker__title">{ item.title || __( 'Untitled Album', 'easy-lightbox-wp' ) }</span>
								<span className="sp-shaped-album-picker__meta">
									{ sprintf(
										/* translators: %d: number of galleries in the album. */
										_n( '%d gallery', '%d galleries', Number( item.count ) || 0, 'easy-lightbox-wp' ),
										Number( item.count ) || 0
									) }
									{ 'publish' !== item.status && ` · ${ item.statusLabel }` }
								</span>
							</span>
						</button>
					</li>
				) ) }
			</ul>
		</div>
	);
}

/**
 * @param {Object}   props
 * @param {Function} props.onSelect    `( id ) => void`.
 * @param {string}   [props.label]     Toggle label.
 * @param {string}   [props.className] Toggle class.
 * @param {number}   [props.exclude]   Album id not to offer.
 * @return {JSX.Element} Dropdown.
 */
export default function AlbumPicker( { onSelect, label, className = 'sp-shaped-gallery-btn', exclude = 0 } ) {
	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-start' } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<button type="button" className={ className } aria-expanded={ isOpen } onClick={ onToggle }>
					{ label || __( 'Use a Saved Album', 'easy-lightbox-wp' ) }
				</button>
			) }
			renderContent={ ( { onClose } ) => (
				<AlbumList
					exclude={ exclude }
					onSelect={ ( id ) => {
						onClose();
						onSelect( id );
					} }
				/>
			) }
		/>
	);
}
