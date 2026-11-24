/**
 * Create Album — name an album of the selected galleries, then place it.
 *
 * Two steps in one dialog. Naming creates the album (published, in the order the
 * galleries are listed) through `POST shaped-gallery/v1/albums`. Once it exists the
 * dialog hands over its shortcode to paste anywhere and a way into the editor; the
 * close button and Escape dismiss it. Placing it on a page is the user's own step,
 * with the shortcode or the Album block, rather than a page the dialog makes for them.
 *
 * Both steps share one frame — a heading with a line under it, one labelled field
 * with help text beneath, and a ruled-off footer with the next step on the right —
 * so the second reads as the first one finished, not as a different dialog.
 *
 * ShapedGallery Pro's dialog (§26). Creating an album is free; adding galleries to
 * an EXISTING album from here is Pro's Add to Album, locked in the selection bar.
 */
import { Spinner, TextControl } from '@wordpress/components';
import { createInterpolateElement, useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Modal, ShortcodeField } from '@shaped-gallery/components';
import { PencilIcon, TickIcon } from '@shaped-gallery/icons';

const TITLE_ID = 'sp-shaped-gallery-create-album-title';

/**
 * Focus a node once the dialog has placed its own initial focus.
 *
 * The Modal focuses its close button when it opens, in an effect that runs after
 * its children's, so focusing here directly would be overridden. A zero timeout
 * runs after that whole commit; a frame would too, but frames are held back in a
 * background tab, where a dialog opened just before switching would then keep
 * focus on Close.
 *
 * @param {Object} ref Ref to the node.
 */
function useFocusOnMount( ref ) {
	useEffect( () => {
		const timer = window.setTimeout( () => ref.current?.focus(), 0 );
		return () => window.clearTimeout( timer );
	}, [ ref ] );
}

/**
 * @param {Object}        props
 * @param {Array<number>} props.galleries Gallery ids, in order.
 * @param {Function}      props.create    `( { title, galleries } ) => Promise<{ id, shortcode, item }>`.
 * @param {Function}      props.onClose   Close.
 * @return {JSX.Element} Dialog.
 */
export default function CreateAlbum( { galleries, create, onClose } ) {
	const [ title, setTitle ] = useState( '' );
	const [ album, setAlbum ] = useState( null );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState( '' );

	// What refuses a second submit: `busy` is the render's, and Enter plus a click in
	// one frame both see it false.
	const submitting = useRef( false );

	const submit = () => {
		// Enter in the field submits too, and must not create a second album mid-request.
		if ( busy || submitting.current ) {
			return;
		}
		submitting.current = true;
		setBusy( true );
		setError( '' );
		create( { title: title.trim(), galleries } )
			.then( ( response ) => {
				setAlbum( {
					id: Number( response?.id ),
					shortcode: response?.shortcode || '',
					editUrl: response?.item?.editUrl || '',
					title: response?.item?.title || title.trim(),
				} );
			} )
			.catch( ( e ) => setError( e?.message || __( 'The album could not be created.', 'easy-lightbox-wp' ) ) )
			.finally( () => {
				submitting.current = false;
				setBusy( false );
			} );
	};

	// One dialog for both steps, so focus stays inside it and goes back where it
	// came from on close, rather than to a second dialog that never saw the opener.
	return (
		<Modal
			opened
			onClose={ onClose }
			className="sp-shaped-gallery-manage-confirm sp-shaped-gallery-create-album"
			labelledBy={ TITLE_ID }
		>
			{ album ? (
				<Created album={ album } count={ galleries.length } />
			) : (
				<Naming
					count={ galleries.length }
					title={ title }
					onTitle={ setTitle }
					busy={ busy }
					error={ error }
					onSubmit={ submit }
					onClose={ onClose }
				/>
			) }
		</Modal>
	);
}

/**
 * A failed request, said where the user is looking.
 *
 * @param {Object} props
 * @param {string} props.message Error text.
 * @return {JSX.Element|null} Notice.
 */
function ErrorNotice( { message } ) {
	if ( ! message ) {
		return null;
	}
	return (
		<p className="sp-shaped-gallery-create-album__notice is-error" role="alert">
			{ message }
		</p>
	);
}

/**
 * The first step: name the album. A form, so Enter creates it.
 *
 * @param {Object}   props
 * @param {number}   props.count    Galleries going in.
 * @param {string}   props.title    Name typed so far.
 * @param {Function} props.onTitle  Name change.
 * @param {boolean}  props.busy     Whether the album is being created.
 * @param {string}   props.error    Last error, if any.
 * @param {Function} props.onSubmit Create the album.
 * @param {Function} props.onClose  Close.
 * @return {JSX.Element} Step.
 */
function Naming( { count, title, onTitle, busy, error, onSubmit, onClose } ) {
	const nameRef = useRef( null );
	useFocusOnMount( nameRef );

	return (
		<form
			onSubmit={ ( event ) => {
				event.preventDefault();
				onSubmit();
			} }
		>
			<div className="sp-shaped-gallery-create-album__head">
				<h2 id={ TITLE_ID } className="sp-shaped-gallery-create-album__title">
					{ __( 'Create Album', 'easy-lightbox-wp' ) }
				</h2>
				<p className="sp-shaped-gallery-create-album__lead">
					{ sprintf(
						/* translators: %d: number of selected galleries. */
						_n(
							'An album of the %d selected gallery, in the order listed.',
							'An album of the %d selected galleries, in the order listed.',
							count,
							'easy-lightbox-wp'
						),
						count
					) }
				</p>
			</div>

			<div className="sp-shaped-gallery-create-album__body">
				<TextControl
					__nextHasNoMarginBottom
					__next40pxDefaultSize
					ref={ nameRef }
					label={ __( 'Album name', 'easy-lightbox-wp' ) }
					value={ title }
					placeholder={ __( 'Untitled Album', 'easy-lightbox-wp' ) }
					help={ __( 'You can rename it, reorder its galleries or add more later.', 'easy-lightbox-wp' ) }
					onChange={ onTitle }
				/>
				<ErrorNotice message={ error } />
			</div>

			<div className="sp-shaped-gallery-create-album__footer">
				<button type="button" className="sp-shaped-gallery-manage-confirm__cancel" onClick={ onClose }>
					{ __( 'Cancel', 'easy-lightbox-wp' ) }
				</button>
				<button type="submit" className="sp-shaped-gallery-manage-confirm__primary" disabled={ busy }>
					{ busy && <Spinner /> }
					{ busy ? __( 'Creating…', 'easy-lightbox-wp' ) : __( 'Create Album', 'easy-lightbox-wp' ) }
				</button>
			</div>
		</form>
	);
}

/**
 * The second step: the album exists, so say so, then hand over its shortcode — the
 * name field's place, since pasting it is what most people came for — and the way
 * into the editor, as a ghost button: a way on, not a step the dialog requires.
 *
 * @param {Object} props
 * @param {Object} props.album `{ id, shortcode, editUrl, title }`.
 * @param {number} props.count Galleries in the album.
 * @return {JSX.Element} Step.
 */
function Created( { album, count } ) {
	const name = album.title || __( 'Untitled Album', 'easy-lightbox-wp' );
	// The submit button that had focus is gone; the heading is what changed, so it
	// takes focus and a screen reader announces the new step.
	const titleRef = useRef( null );
	useFocusOnMount( titleRef );

	return (
		<>
			<div className="sp-shaped-gallery-create-album__head">
				<h2 id={ TITLE_ID } ref={ titleRef } tabIndex={ -1 } className="sp-shaped-gallery-create-album__title">
					<span className="sp-shaped-gallery-create-album__tick" aria-hidden="true">
						<TickIcon size={ 14 } />
					</span>
					{ __( 'Album Created', 'easy-lightbox-wp' ) }
				</h2>
				<p className="sp-shaped-gallery-create-album__lead">
					{ createInterpolateElement(
						sprintf(
							/* translators: 1: album name, 2: number of galleries in it. */
							_n(
								'<name>%1$s</name> is ready with %2$d gallery.',
								'<name>%1$s</name> is ready with %2$d galleries.',
								count,
								'easy-lightbox-wp'
							),
							name,
							count
						),
						{ name: <strong /> }
					) }
				</p>
			</div>

			<div className="sp-shaped-gallery-create-album__body">
				<div className="sp-shaped-gallery-create-album__field">
					<span className="sp-shaped-gallery-create-album__label">
						{ __( 'Shortcode', 'easy-lightbox-wp' ) }
					</span>
					<ShortcodeField
						value={ album.shortcode }
						label={ __( 'Album shortcode', 'easy-lightbox-wp' ) }
						copyLabel={ __( 'Copy shortcode', 'easy-lightbox-wp' ) }
						copiedLabel={ __( 'Copied', 'easy-lightbox-wp' ) }
					/>
					<span className="sp-shaped-gallery-create-album__help">
						{ __( 'Paste it into any page, post or widget.', 'easy-lightbox-wp' ) }
					</span>
				</div>
			</div>

			{ album.editUrl && (
				<div className="sp-shaped-gallery-create-album__footer">
					<a className="sp-shaped-gallery-create-album__edit" href={ album.editUrl }>
						<PencilIcon size={ 16 } />
						{ __( 'Edit Album', 'easy-lightbox-wp' ) }
					</a>
				</div>
			) }
		</>
	);
}
