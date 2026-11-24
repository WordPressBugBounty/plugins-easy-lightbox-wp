/**
 * A placement whose saved post can't be shown here, for a reason other than it
 * being gone (`./placement`): this user may not open it, or it didn't load.
 *
 * Read-only on purpose. The post still exists, so nothing here offers to replace it
 * or to remove the block — a page someone may edit is not a reason to take away a
 * gallery that visitors still see. A failed load can be asked for again.
 *
 * The explanation is the placeholder's body, not its `instructions`: core hides
 * those on a block narrower than 480px, which on a phone left only the label.
 */
import { useBlockProps } from '@wordpress/block-editor';
import { Placeholder } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { ShapedMark } from '@shaped-gallery/icons';
import { DENIED } from './placement';

/**
 * @param {Object}   props
 * @param {string}   props.state   DENIED or FAILED.
 * @param {?Object}  props.error   The REST error the load failed with.
 * @param {Function} props.onRetry Ask for the post again.
 * @return {JSX.Element} Placeholder.
 */
export default function PlacementUnavailable( { state, error, onRetry } ) {
	const blockProps = useBlockProps( { className: 'shaped-gallery-block-editor sp-shaped-album-editor' } );

	if ( DENIED === state ) {
		return (
			<div { ...blockProps }>
				<Placeholder icon={ <ShapedMark size={ 24 } /> } label={ __( 'Saved gallery or album', 'easy-lightbox-wp' ) }>
					<p className="sp-shaped-album-placement__note">
						{ __(
							'This block shows a saved gallery or album that you don’t have permission to edit. It stays on the page as it is; ask an administrator to change it.',
							'easy-lightbox-wp'
						) }
					</p>
				</Placeholder>
			</div>
		);
	}

	const reason = String( error?.message || '' ).trim();

	return (
		<div { ...blockProps }>
			<Placeholder icon={ <ShapedMark size={ 24 } /> } label={ __( 'Couldn’t load this gallery or album', 'easy-lightbox-wp' ) }>
				<p className="sp-shaped-album-placement__note">
					{ reason || __( 'The saved gallery or album this block shows didn’t load. Nothing on the page was changed.', 'easy-lightbox-wp' ) }
				</p>
				<button type="button" className="sp-shaped-gallery-btn sp-shaped-gallery-btn--primary" onClick={ onRetry }>
					{ __( 'Retry', 'easy-lightbox-wp' ) }
				</button>
			</Placeholder>
		</div>
	);
}
