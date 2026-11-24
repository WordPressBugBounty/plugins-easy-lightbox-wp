/**
 * One gallery row: select, title, shortcode, date, actions.
 *
 * The title links to the native block editor (`editUrl` comes from the REST payload,
 * built by GalleryEditor::edit_url()), so there is no second URL format in JS to keep
 * in step with the PHP one.
 *
 * In the Trash a row is read-only — core will not open a trashed post's editor —
 * so its title is plain text, it says when it was trashed and how long until it is
 * gone for good, and its actions are Restore and Delete Permanently (Pro's row).
 * Elsewhere its Delete moves it to the Trash, where the site has one.
 */
import { Tooltip } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { ShortcodeField } from '@shaped-gallery/components';
import { PencilIcon, DuplicateIcon, RestoreIcon, TrashIcon } from '@shaped-gallery/icons';
import { trashChips } from './chips';

/** Hover delay before an action tooltip opens, matching the sibling plugin's table. */
const TOOLTIP_DELAY = 300;

/**
 * @param {Object}   props
 * @param {Object}   props.gallery     Gallery row from REST.
 * @param {Object}   props.copy        Localized manage-screen copy.
 * @param {boolean}  props.selected    Whether the row is checked.
 * @param {Function} props.onSelect    Select handler, called with (id, checked).
 * @param {Function} props.onDuplicate Duplicate handler, called with the gallery.
 * @param {Function} props.onDelete    Delete handler, called with the gallery.
 * @param {boolean}  props.busy        Whether a request is in flight.
 * @param {boolean}  [props.inTrash]   Whether the row is in the Trash view.
 * @param {boolean}  [props.trashOn]   Whether Delete moves to the Trash on this site.
 * @param {Function} [props.onRestore] Restore handler (Trash), called with the gallery.
 * @param {Function} [props.onPurge]   Delete Permanently handler (Trash), called with the gallery.
 * @return {JSX.Element} Row.
 */
export default function GalleryRow( {
	gallery,
	copy,
	selected,
	onSelect,
	onDuplicate,
	onDelete,
	busy,
	inTrash = false,
	trashOn = true,
	onRestore,
	onPurge,
} ) {
	const title = gallery.title || copy.untitledLabel || __( '(no title)', 'easy-lightbox-wp' );
	const rowLabel = sprintf(
		/* translators: %s: title of the item being selected. */
		__( 'Select %s', 'easy-lightbox-wp' ),
		title
	);
	const actions = copy.actions || {};
	const chips = inTrash ? trashChips( gallery ) : [];
	const deleteLabel = trashOn
		? actions.trash || __( 'Move to Trash', 'easy-lightbox-wp' )
		: actions.delete || __( 'Delete', 'easy-lightbox-wp' );
	const purgeLabel = actions.purge || __( 'Delete Permanently', 'easy-lightbox-wp' );
	const restoreLabel = actions.restore || __( 'Restore', 'easy-lightbox-wp' );

	return (
		<tr className="sp-shaped-gallery-manage__row">
			<td className="sp-shaped-gallery-manage__cell sp-shaped-gallery-manage__cell--check">
				<input
					type="checkbox"
					checked={ selected }
					aria-label={ rowLabel }
					onChange={ ( event ) => onSelect( gallery.id, event.target.checked ) }
				/>
			</td>

			<td className="sp-shaped-gallery-manage__cell sp-shaped-gallery-manage__cell--title">
				<div className="sp-shaped-gallery-manage__titlewrap">
					{ /* The picture that stands for the row — a gallery's first item, an
					   album's first gallery's — so two similarly named rows are told apart
					   at a glance. An album's sits on a small deck of cards, so albums and
					   galleries read apart in the list too. */ }
					<span className={ `sp-shaped-gallery-manage__cover${ 'album' === gallery.kind ? ' is-album' : '' }` } aria-hidden="true">
						{ gallery.cover?.url && <img src={ gallery.cover.url } alt="" loading="lazy" /> }
					</span>
					<span>
						{ inTrash ? (
							<span className="sp-shaped-gallery-manage__title is-plain">{ title }</span>
						) : (
							<a className="sp-shaped-gallery-manage__title" href={ gallery.editUrl }>
								{ title }
							</a>
						) }
						{ /* Layout + item count are what distinguish two similarly named
						   galleries; the design has no column for them, so they ride
						   under the title. */ }
						<span className="sp-shaped-gallery-manage__meta">
							{ /* Each row says what it is first (§26): albums and galleries share
							   one list, and an album's count is of galleries, not photos. */ }
							<span className="sp-shaped-gallery-manage__kind">
								{ 'album' === gallery.kind ? __( 'Album', 'easy-lightbox-wp' ) : __( 'Gallery', 'easy-lightbox-wp' ) }
							</span>
							{ ' · ' }
							{ gallery.layoutLabel }
							{ ' · ' }
							{ 'album' === gallery.kind
								? sprintf(
									/* translators: %d: number of galleries in the album. */
									_n( '%d gallery', '%d galleries', Number( gallery.count || 0 ), 'easy-lightbox-wp' ),
									Number( gallery.count || 0 )
								)
								: sprintf(
									/* translators: %d: number of images in the gallery. */
									_n( '%d item', '%d items', Number( gallery.count || 0 ), 'easy-lightbox-wp' ),
									Number( gallery.count || 0 )
								) }
						</span>
						{ chips.length > 0 && (
							<span className="sp-shaped-gallery-manage__chips">
								{ chips.map( ( chip ) => (
									<span key={ chip.key } className={ `sp-shaped-gallery-manage__chip is-${ chip.tone }` }>
										{ chip.text }
									</span>
								) ) }
							</span>
						) }
					</span>
				</div>
			</td>

			<td className="sp-shaped-gallery-manage__cell sp-shaped-gallery-manage__cell--shortcode">
				{ inTrash ? (
					<span className="sp-shaped-gallery-manage__chip is-muted">
						{ __( 'Not shown while in the Trash', 'easy-lightbox-wp' ) }
					</span>
				) : (
					<ShortcodeField
						value={ gallery.shortcode }
						label={ sprintf(
							/* translators: %s: gallery title. */
							__( 'Shortcode for %s', 'easy-lightbox-wp' ),
							title
						) }
						copyLabel={ copy.copyLabel }
						copiedLabel={ copy.copiedLabel }
					/>
				) }
			</td>

			<td className="sp-shaped-gallery-manage__cell sp-shaped-gallery-manage__cell--date">
				<span className="sp-shaped-gallery-manage__status">
					{ inTrash ? __( 'Trashed', 'easy-lightbox-wp' ) : gallery.statusLabel }
				</span>
				<span className="sp-shaped-gallery-manage__date">
					{ inTrash ? gallery.trashedDate || gallery.date : gallery.date }
				</span>
			</td>

			<td className="sp-shaped-gallery-manage__cell sp-shaped-gallery-manage__cell--actions">
				{ /*
				 * Tooltips, not `title`: the native attribute is styled by the browser
				 * (so it cannot follow the design), opens after a fixed ~1s delay, and
				 * never appears on keyboard focus. Core's Tooltip does all three, and
				 * the label it shows is the short verb — the row's own name stays on
				 * `aria-label`, where it disambiguates one row's Delete from another's
				 * without repeating the title in a bubble on every hover.
				 */ }
				<div className="sp-shaped-gallery-manage__actions">
					{ inTrash ? (
						<>
							<Tooltip text={ restoreLabel } delay={ TOOLTIP_DELAY } placement="top">
								<button
									type="button"
									className="sp-shaped-gallery-manage__action"
									onClick={ () => onRestore( gallery ) }
									disabled={ busy }
									aria-label={ `${ restoreLabel }: ${ title }` }
								>
									<RestoreIcon />
								</button>
							</Tooltip>
							<Tooltip text={ purgeLabel } delay={ TOOLTIP_DELAY } placement="top">
								<button
									type="button"
									className="sp-shaped-gallery-manage__action sp-shaped-gallery-manage__action--danger"
									onClick={ () => onPurge( gallery ) }
									disabled={ busy }
									aria-label={ `${ purgeLabel }: ${ title }` }
								>
									<TrashIcon />
								</button>
							</Tooltip>
						</>
					) : (
						<>
							<Tooltip
								text={ actions.edit || __( 'Edit', 'easy-lightbox-wp' ) }
								delay={ TOOLTIP_DELAY }
								placement="top"
							>
								<a
									className="sp-shaped-gallery-manage__action"
									href={ gallery.editUrl }
									aria-label={ `${ actions.edit || __( 'Edit', 'easy-lightbox-wp' ) }: ${ title }` }
								>
									<PencilIcon />
								</a>
							</Tooltip>
							<Tooltip
								text={ actions.duplicate || __( 'Duplicate', 'easy-lightbox-wp' ) }
								delay={ TOOLTIP_DELAY }
								placement="top"
							>
								<button
									type="button"
									className="sp-shaped-gallery-manage__action"
									onClick={ () => onDuplicate( gallery ) }
									disabled={ busy }
									aria-label={ `${ actions.duplicate || __( 'Duplicate', 'easy-lightbox-wp' ) }: ${ title }` }
								>
									<DuplicateIcon />
								</button>
							</Tooltip>
							<Tooltip text={ deleteLabel } delay={ TOOLTIP_DELAY } placement="top">
								<button
									type="button"
									className="sp-shaped-gallery-manage__action sp-shaped-gallery-manage__action--danger"
									onClick={ () => onDelete( gallery ) }
									disabled={ busy }
									aria-label={ `${ deleteLabel }: ${ title }` }
								>
									<TrashIcon />
								</button>
							</Tooltip>
						</>
					) }
				</div>
			</td>
		</tr>
	);
}
