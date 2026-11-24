/**
 * The frame both album windows are drawn in: the plugin's own media window.
 *
 * Same core `Modal`, overlay, sidebar, title band, split and footer as the media
 * window a gallery block opens (`media-manager/MediaModal.jsx`, styled in
 * styles/chrome.scss), so Add Galleries and Edit Album read as two more screens of
 * that window rather than a second dialog design. The sidebar's Actions group
 * switches between the album's screens the way the media window's switches between
 * Edit Gallery and Add to Gallery.
 *
 * The window is named by `label` (`contentLabel`): its header is hidden, and core's
 * `aria-labelledby` would point at a heading that is never drawn. A screen switch, a
 * removed card or a closed question can take the focused element out of the window;
 * focus then lands on the heading rather than falling to the page behind it.
 *
 * Switching between the album's windows ({@see AlbumSwitchContext}) unmounts one
 * core `Modal` and mounts the next in the same commit. Left alone, the new one plays
 * core's OPEN animation: its backdrop fades in from clear, so the page behind
 * flashes through, and its frame zooms up from 90% (slides up from below on a
 * phone) — the jolt of a window closing and reopening. A switch therefore skips
 * both and fades only the screen's contents up, over a backdrop, frame and sidebar
 * that hold still.
 */
import { Modal } from '@wordpress/components';
import { createContext, useContext, useEffect, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon, chevronLeft, close } from '@wordpress/icons';

/**
 * Whether the window opening now is a switch from the album's other window
 * (Edit Album ⇄ Add Galleries) rather than a fresh open. `useAlbumModals` provides
 * it; any other opener leaves it false and keeps core's open animation.
 */
export const AlbumSwitchContext = createContext( false );

/**
 * Keeps focus inside the window when the element holding it is removed.
 *
 * A browser sends focus to `<body>` when the focused element leaves the DOM, which
 * behind a modal is the page the window covers: the next Tab starts from the top of
 * the document and a screen reader is left nowhere. Any change inside the window
 * that leaves focus there moves it to the heading instead. Explicit targets (the
 * moved card, the next card, the name field) are set by the screens themselves and
 * run first; this is only the floor under them.
 *
 * @param {Object} headingRef Ref to the window's heading.
 */
function useFocusFloor( headingRef ) {
	useEffect( () => {
		const heading = headingRef.current;
		const frame = heading?.closest( '.components-modal__frame' );
		if ( ! frame ) {
			return undefined;
		}
		const doc = heading.ownerDocument;
		const observer = new doc.defaultView.MutationObserver( () => {
			if ( ! doc.activeElement || doc.activeElement === doc.body ) {
				heading.focus();
			}
		} );
		observer.observe( frame, { childList: true, subtree: true } );
		return () => observer.disconnect();
	}, [ headingRef ] );
}

/**
 * @param {Object}   props
 * @param {string}   props.label       Accessible name of the window.
 * @param {Array}    props.actions     `{ id, label, current?, back?, onClick? }` for the Actions group.
 * @param {Node}     props.title       The heading.
 * @param {Function} props.onClose     Close request (close button, Escape, backdrop).
 * @param {Function} [props.onBack]    Shows a back arrow before the heading.
 * @param {string}   [props.backLabel] The back arrow's accessible name.
 * @param {boolean}  [props.busy]      Saving: the window ignores input until done.
 * @param {Node}     [props.footer]    The footer's contents.
 * @param {Node}     [props.overlay]   A question drawn over the window.
 * @param {Node}     props.children    The split: main column and details panel.
 * @return {JSX.Element} Window.
 */
export function AlbumWindow( { label, actions, title, onClose, onBack, backLabel = '', busy = false, footer = null, overlay = null, children } ) {
	const headingRef = useRef( null );
	const switching = useContext( AlbumSwitchContext );
	useFocusFloor( headingRef );

	return (
		<Modal
			contentLabel={ label }
			onRequestClose={ onClose }
			className={ `sp-shaped-gallery-media-modal sp-shaped-album-modal${ switching ? ' is-switch' : '' }${ busy ? ' is-busy' : '' }` }
			overlayClassName={ `sp-shaped-gallery-media-modal__overlay${ switching ? ' is-album-switch' : '' }` }
			__experimentalHideHeader
		>
			<div className="sp-shaped-gallery-media-modal__layout" aria-busy={ busy }>
				<nav className="sp-shaped-gallery-media-modal__sidebar" aria-label={ __( 'Album actions', 'easy-lightbox-wp' ) }>
					<div className="sp-shaped-gallery-source__group">
						<h3 className="sp-shaped-gallery-source__heading">{ __( 'Actions', 'easy-lightbox-wp' ) }</h3>
						<ul className="sp-shaped-gallery-source__list">
							{ actions.map( ( action ) => (
								<li key={ action.id }>
									<button
										type="button"
										className={ [
											'sp-shaped-gallery-source__item',
											'sp-shaped-gallery-source__item--action',
											action.current ? 'is-active' : 'is-link',
										].join( ' ' ) }
										aria-current={ action.current ? 'true' : undefined }
										onClick={ action.current ? undefined : action.onClick }
									>
										{ action.back && <Icon icon={ chevronLeft } size={ 20 } /> }
										<span className="sp-shaped-gallery-source__label">{ action.label }</span>
									</button>
								</li>
							) ) }
						</ul>
					</div>
				</nav>

				<div className="sp-shaped-gallery-media-modal__content-wrap">
					<header className="sp-shaped-gallery-media-modal__topbar">
						<div className="sp-shaped-album-modal__ttl">
							{ onBack && (
								<button type="button" className="sp-shaped-album-modal__back" onClick={ onBack } aria-label={ backLabel }>
									<Icon icon={ chevronLeft } size={ 28 } />
								</button>
							) }
							<h1 ref={ headingRef } className="sp-shaped-gallery-media-modal__heading" tabIndex={ -1 }>
								{ title }
							</h1>
						</div>
						<button
							type="button"
							className="sp-shaped-gallery-media-modal__close"
							aria-label={ __( 'Close dialog', 'easy-lightbox-wp' ) }
							onClick={ onClose }
						>
							<Icon icon={ close } size={ 28 } />
						</button>
					</header>

					<div className="sp-shaped-gallery-media-modal__split sp-shaped-album-modal__split">{ children }</div>
				</div>
			</div>

			{ footer && <footer className="sp-shaped-gallery-media-modal__footer sp-shaped-album-modal__footer">{ footer }</footer> }
			{ overlay }
		</Modal>
	);
}

/**
 * "Discard …?" asked inside the window, over its contents, so the window itself
 * stays put behind the question. Keep Editing takes focus: it is the safe answer.
 * Answered, focus goes back to the control that asked, when it is still there.
 *
 * @param {Object}   props
 * @param {string}   props.title     Question.
 * @param {string}   props.body      What discarding loses.
 * @param {string}   props.confirm   The discard button's label.
 * @param {Function} props.onKeep    Keep editing.
 * @param {Function} props.onConfirm Discard.
 * @return {JSX.Element} Overlay.
 */
export function ConfirmOverlay( { title, body, confirm, onKeep, onConfirm } ) {
	const keepRef = useRef( null );

	useEffect( () => {
		const asker = keepRef.current?.ownerDocument.activeElement;
		keepRef.current?.focus();
		return () => {
			if ( asker?.isConnected ) {
				asker.focus();
			}
		};
	}, [] );

	return (
		<div className="sp-shaped-album-confirm">
			<div
				className="sp-shaped-album-confirm__card"
				role="alertdialog"
				aria-modal="true"
				aria-labelledby="sp-shaped-album-confirm-t"
				aria-describedby="sp-shaped-album-confirm-d"
			>
				<h2 id="sp-shaped-album-confirm-t">{ title }</h2>
				<p id="sp-shaped-album-confirm-d">{ body }</p>
				<div className="sp-shaped-album-confirm__acts">
					<button type="button" ref={ keepRef } className="sp-shaped-album-btn" onClick={ onKeep }>
						{ __( 'Keep Editing', 'easy-lightbox-wp' ) }
					</button>
					<button type="button" className="sp-shaped-album-btn is-danger" onClick={ onConfirm }>
						{ confirm }
					</button>
				</div>
			</div>
		</div>
	);
}
