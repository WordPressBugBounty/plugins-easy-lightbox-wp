/**
 * The pieces both album windows share: a gallery's cover with its count, and the
 * right-hand details panel — Gallery Details for the gallery last clicked, Album
 * Details when none is — like the media window's Attachment Details.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import { photosIcon } from '@shaped-gallery/icons';
import { LAYOUTS, PRO_LAYOUTS } from '@shaped-gallery/picker';

/**
 * A layout's registry entry, by id — Pro's layouts included, so a gallery saved in
 * Metro (or an album stored as Metro) is named for what it is.
 *
 * @param {string} id Layout id.
 * @return {?Object} `{ id, label, icon }`.
 */
export const layoutOf = ( id ) => [ ...LAYOUTS, ...PRO_LAYOUTS ].find( ( layout ) => layout.id === id ) || null;

/**
 * "N items", for screen readers beside a card's visible count.
 *
 * @param {number} count Items.
 * @return {JSX.Element} Hidden text.
 */
export const CountText = ( { count } ) => (
	<span className="screen-reader-text">
		{ ' · ' }
		{ sprintf(
			/* translators: %d: number of photos in a gallery. */
			_n( '%d item', '%d items', count, 'easy-lightbox-wp' ),
			count
		) }
	</span>
);

/**
 * A gallery's cover in the album windows, with its photo count riding on it. Pro's
 * name: Pro draws it as a small stack, two edges behind the cover. Here it is flat —
 * Stacked covers are a Pro feature (`albumStackedCovers`) that a Free album's page
 * never draws, so the windows don't promise it either.
 *
 * @param {Object} props
 * @param {string} props.url   Cover URL ('' for none).
 * @param {number} props.count Photos.
 * @return {JSX.Element} Stack.
 */
export function GalleryStack( { url, count } ) {
	return (
		<span className="sp-shaped-album-stack" aria-hidden="true">
			{ url ? (
				<img src={ url } alt="" loading="lazy" draggable="false" />
			) : (
				<span className="sp-shaped-album-stack__blank">
					<Icon icon={ photosIcon } size={ 28 } />
				</span>
			) }
			<span className="sp-shaped-album-count">
				<Icon icon={ photosIcon } size={ 14 } />
				{ count }
			</span>
		</span>
	);
}

/**
 * Album Details: the album at a glance, and what to do next.
 *
 * @param {Object}        props
 * @param {string}        props.name    Album name.
 * @param {number}        props.count   Galleries in the album.
 * @param {string}        props.layout  Layout id.
 * @param {number}        props.columns Desktop columns.
 * @param {Array<string>} props.covers  Cover URLs, in album order.
 * @param {string}        props.hint    The panel's one line of guidance.
 * @return {JSX.Element} Panel.
 */
export function AlbumDetails( { name, count, layout, columns, covers, hint } ) {
	const label = layoutOf( layout )?.label || layout;
	const shown = covers.slice( 0, 8 );

	return (
		<aside className="sp-shaped-album-details" aria-labelledby="sp-shaped-album-details-h">
			<h2 className="sp-shaped-album-details__h" id="sp-shaped-album-details-h">
				{ __( 'Album Details', 'easy-lightbox-wp' ) }
			</h2>
			<div className="sp-shaped-album-details__id">
				<b className="sp-shaped-album-details__t">{ name }</b>
				<span className="sp-shaped-album-details__m">
					{ count
						? sprintf(
							/* translators: 1: number of galleries, 2: layout name, 3: number of columns. */
							_n( '%1$d gallery · %2$s, %3$d columns', '%1$d galleries · %2$s, %3$d columns', count, 'easy-lightbox-wp' ),
							count,
							label,
							columns
						)
						: sprintf(
							/* translators: 1: layout name, 2: number of columns. */
							__( 'No galleries yet · %1$s, %2$d columns', 'easy-lightbox-wp' ),
							label,
							columns
						) }
				</span>
			</div>
			{ shown.length > 0 && (
				<div className="sp-shaped-album-details__covs" aria-hidden="true">
					{ shown.map( ( url, index ) =>
						url ? <img key={ index } src={ url } alt="" loading="lazy" /> : <span key={ index } className="sp-shaped-album-details__more" />
					) }
					{ covers.length > 8 && <span className="sp-shaped-album-details__more">+{ covers.length - 8 }</span> }
				</div>
			) }
			<p className="sp-shaped-album-details__hint">{ hint }</p>
		</aside>
	);
}

/**
 * Gallery Details, read top to bottom as what the gallery is, then what this album
 * makes of it: the cover the album shows with the gallery's name, the facts (photos,
 * layout, status, and a note on them), any album-only fields, and what can be done.
 *
 * @param {Object}  props
 * @param {string}  props.title      Title.
 * @param {boolean} [props.isNew]    Made in this window, not saved yet.
 * @param {string}  props.cover      Cover URL.
 * @param {string}  [props.coverTag] A tag on the cover ("Album cover").
 * @param {number}  props.count      Photos.
 * @param {string}  props.layout     Layout id.
 * @param {string}  props.status     Status, in words.
 * @param {string}  [props.usedOn]   Where it is shown now ("Page: About").
 * @param {string}  [props.note]     A note under the facts.
 * @param {boolean} [props.noteErr]  Whether the note is an error.
 * @param {Node}    [props.children] Album-only fields, after the facts.
 * @param {Node}    [props.actions]  Buttons.
 * @return {JSX.Element} Panel.
 */
export function GalleryDetails( { title, isNew = false, cover, coverTag = '', count, layout, status, usedOn = '', note = '', noteErr = false, children, actions } ) {
	const entry = layoutOf( layout );

	return (
		<aside className="sp-shaped-album-details" aria-labelledby="sp-shaped-album-details-h">
			<h2 className="sp-shaped-album-details__h" id="sp-shaped-album-details-h">
				{ __( 'Gallery Details', 'easy-lightbox-wp' ) }
			</h2>
			<div className="sp-shaped-album-details__cov">
				{ cover ? (
					<img src={ cover } alt="" />
				) : (
					<span className="sp-shaped-album-stack__blank">
						<Icon icon={ photosIcon } size={ 28 } />
					</span>
				) }
				{ coverTag && <span className="sp-shaped-album-details__tag">{ coverTag }</span> }
				<span className="sp-shaped-album-count" aria-hidden="true">
					<Icon icon={ photosIcon } size={ 14 } />
					{ count }
				</span>
			</div>
			<div className="sp-shaped-album-details__id">
				<b className="sp-shaped-album-details__t">{ title }</b>
				{ isNew && <em className="sp-shaped-album-tag is-new">{ __( 'New', 'easy-lightbox-wp' ) }</em> }
			</div>
			<dl className="sp-shaped-album-details__dl">
				<dt>{ __( 'Photos', 'easy-lightbox-wp' ) }</dt>
				<dd>{ count }</dd>
				<dt>{ __( 'Layout', 'easy-lightbox-wp' ) }</dt>
				<dd className="sp-shaped-album-details__lay">
					{ entry?.icon && <span aria-hidden="true">{ entry.icon }</span> }
					<span>{ entry?.label || layout }</span>
				</dd>
				<dt>{ __( 'Status', 'easy-lightbox-wp' ) }</dt>
				<dd>{ status }</dd>
				{ usedOn && (
					<>
						<dt>{ __( 'Used on', 'easy-lightbox-wp' ) }</dt>
						<dd>{ usedOn }</dd>
					</>
				) }
			</dl>
			{ note && <p className={ `sp-shaped-album-details__note${ noteErr ? ' is-err' : '' }` }>{ note }</p> }
			{ children }
			{ actions && <div className="sp-shaped-album-details__acts">{ actions }</div> }
		</aside>
	);
}
