/**
 * The bar an album shows while it still holds an Album Demo's sample galleries.
 *
 * An Album Demo's Insert copies the demo's galleries in, photos and all, so the
 * album looks finished the moment it lands. This says that what it shows is a
 * sample and offers the one step that makes it the user's: replace the samples
 * with their own galleries (`useAlbumModals#openReplace`), keeping the design.
 *
 * It is drawn on the canvas, not as a core Notice: the canvas is an iframe that
 * does not load the components stylesheet, and `ReturnBar` already sets the look a
 * bar there has. It is editor-only and goes away by itself once no sample is left
 * (`sampleIds()` reads each gallery's REST row). Dismissing hides it until the
 * editor is next opened; the samples are still there, so it comes back.
 */
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, close, info } from '@wordpress/icons';

/**
 * @param {Object}        props
 * @param {Array<number>} props.samples   The album's sample gallery ids.
 * @param {Function}      props.onReplace Open the replace window.
 * @return {?JSX.Element} Bar, or null when there is nothing to replace.
 */
export default function SampleNotice( { samples, onReplace } ) {
	const [ dismissed, setDismissed ] = useState( false );

	if ( dismissed || ! samples?.length ) {
		return null;
	}

	const message = sprintf(
		/* translators: %d: number of sample galleries in the album. */
		_n(
			'This album shows %d sample gallery from a Ready Pattern. Replace it with your own galleries. The album’s design stays.',
			'This album shows %d sample galleries from a Ready Pattern. Replace them with your own galleries. The album’s design stays.',
			samples.length,
			'easy-lightbox-wp'
		),
		samples.length
	);

	return (
		<div className="sp-shaped-gallery-return sp-shaped-album-sample" role="note">
			<Icon className="sp-shaped-gallery-return__icon" icon={ info } size={ 20 } />
			<span className="sp-shaped-gallery-return__text">{ message }</span>
			<button type="button" className="sp-shaped-gallery-return__back sp-shaped-album-sample__replace" onClick={ onReplace }>
				{ __( 'Replace with My Galleries', 'easy-lightbox-wp' ) }
			</button>
			<button
				type="button"
				className="sp-shaped-album-sample__dismiss"
				aria-label={ __( 'Dismiss', 'easy-lightbox-wp' ) }
				onClick={ () => setDismissed( true ) }
			>
				<Icon icon={ close } size={ 18 } />
			</button>
		</div>
	);
}
