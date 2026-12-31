/**
 * A gallery's title in an album, typed in place: on the album canvas (a cover's
 * Rename in Album, or one click on its title) and in Edit Album (one click on a
 * card's title). Enter or leaving the field keeps what was typed; Escape keeps the
 * title as it was. What is kept, and what blank means, is the caller's
 * (`ownTitle()`): the field only reports the text.
 */
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * @param {Object}   props
 * @param {string}   props.initial     Title shown now, selected so typing replaces it.
 * @param {string}   props.placeholder The gallery's own title.
 * @param {Function} props.onCommit    `( value ) => void` — Enter, or leaving the field.
 * @param {Function} props.onCancel    `() => void` — Escape.
 * @param {Function} [props.returnTo]  `( field ) => ?HTMLElement`: what Enter and Escape
 *                                     hand the keyboard back to, once the field is gone.
 * @param {string}   [props.className] Extra class, for where the field sits.
 * @param {Object}   [props.style]     Inline style, for where the field sits.
 * @return {JSX.Element} Field.
 */
export default function TitleField( { initial, placeholder, onCommit, onCancel, returnTo, className = '', style } ) {
	const [ value, setValue ] = useState( initial );
	const ref = useRef( null );
	// Enter commits, then the field unmounts and blurs; the blur must not commit again.
	const done = useRef( false );

	useEffect( () => {
		ref.current?.focus();
		ref.current?.select();
	}, [] );

	/*
	 * Escape is caught on the field itself, natively. Core's block canvas listens
	 * for Escape on an ancestor (its tab-navigation handler, which moves focus out of
	 * the canvas), and React's own handler only sees the event at the canvas body,
	 * after that — so the field lost focus first and its blur KEPT what was typed,
	 * the opposite of what Escape promises. Core skips an event already handled
	 * (`defaultPrevented`); stopping it here also keeps it from deselecting the block.
	 * In Edit Album the same keeps Escape from closing the window: core's Modal skips
	 * a handled Escape too.
	 */
	const cancel = useRef( null );
	useEffect( () => {
		const field = ref.current;
		const onKeyDown = ( event ) => {
			if ( 'Escape' === event.key ) {
				event.preventDefault();
				event.stopPropagation();
				cancel.current?.();
			}
		};
		field?.addEventListener( 'keydown', onKeyDown );
		return () => field?.removeEventListener( 'keydown', onKeyDown );
	}, [] );

	const finish = ( keep, refocus ) => {
		if ( done.current ) {
			return;
		}
		done.current = true;
		// Enter and Escape hand the keyboard back (`returnTo`); a blur has already sent
		// focus where the user wanted it.
		const back = refocus && returnTo && ref.current ? returnTo( ref.current ) : null;
		if ( keep ) {
			onCommit( value );
		} else {
			onCancel();
		}
		if ( back ) {
			back.ownerDocument.defaultView.requestAnimationFrame( () => back.focus() );
		}
	};

	cancel.current = () => finish( false, true );

	return (
		<input
			ref={ ref }
			className={ [ 'sp-shaped-album-tile__title', className ].filter( Boolean ).join( ' ' ) }
			style={ style }
			value={ value }
			placeholder={ placeholder }
			aria-label={ __( 'Title in this album', 'easy-lightbox-wp' ) }
			autoComplete="off"
			onChange={ ( event ) => setValue( event.target.value ) }
			onBlur={ () => finish( true, false ) }
			onKeyDown={ ( event ) => {
				if ( 'Enter' === event.key ) {
					event.preventDefault();
					finish( true, true );
				}
			} }
		/>
	);
}
