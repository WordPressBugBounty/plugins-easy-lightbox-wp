/**
 * The Trash's toolbar — what the toolbar card shows in place of the tabs while the
 * Trash is open: the way back, what this list is, how long things stay in it, and
 * Empty Trash. ShapedGallery Pro's bar.
 *
 * The Trash holds both galleries and albums in one list, so it has no tabs; and it
 * has no Add New, since nothing is created here.
 */
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, arrowLeft } from '@wordpress/icons';
import { TrashIcon } from '@shaped-gallery/icons';

/**
 * @param {Object}   props
 * @param {number}   props.count   Items in the Trash.
 * @param {number}   props.days    Days before WordPress deletes an item for good.
 * @param {Function} props.onBack  Back to the list.
 * @param {Function} props.onEmpty Empty the Trash (asks first).
 * @param {boolean}  props.busy    Whether a request is in flight.
 * @return {JSX.Element} Bar.
 */
export default function TrashBar( { count, days, onBack, onEmpty, busy } ) {
	return (
		<div className="sp-shaped-gallery-manage__toolbar sp-shaped-gallery-manage__trashbar">
			<div className="sp-shaped-gallery-manage__toolbar-start">
				<button type="button" className="sp-shaped-gallery-manage__back" onClick={ onBack }>
					<Icon icon={ arrowLeft } size={ 20 } />
					{ __( 'Galleries & Albums', 'easy-lightbox-wp' ) }
				</button>

				<div className="sp-shaped-gallery-manage__trashhead">
					<h2 className="sp-shaped-gallery-manage__trashtitle">
						{ __( 'Trash', 'easy-lightbox-wp' ) }
						<span className="sp-shaped-gallery-manage__tab-count">{ count }</span>
					</h2>
					{ days > 0 && (
						<p className="sp-shaped-gallery-manage__trashnote">
							{ sprintf(
								/* translators: %d: number of days. */
								_n(
									'Items in the Trash are deleted permanently after %d day. Restore one to show it again wherever it was placed.',
									'Items in the Trash are deleted permanently after %d days. Restore one to show it again wherever it was placed.',
									days,
									'easy-lightbox-wp'
								),
								days
							) }
						</p>
					) }
				</div>
			</div>

			{ count > 0 && (
				<button
					type="button"
					className="sp-shaped-gallery-manage__btn sp-shaped-gallery-manage__btn--danger"
					onClick={ onEmpty }
					disabled={ busy }
				>
					<TrashIcon />
					{ __( 'Empty Trash', 'easy-lightbox-wp' ) }
				</button>
			) }
		</div>
	);
}
