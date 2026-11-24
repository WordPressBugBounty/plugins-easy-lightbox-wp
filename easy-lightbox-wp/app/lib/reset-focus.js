/**
 * Focus hand-off for the reset button (§6.7).
 *
 * A reset button is rendered only while its value differs from the default, so the
 * click that resets the value also unmounts the button that holds focus — the browser
 * then drops focus to <body> and a keyboard user loses their place in the inspector.
 * This gives focus to the control's own input instead. It must run while the button
 * is still in the DOM and still focused (the component calls it from its unmount
 * cleanup): a check after removal races the re-render and finds <body> already.
 */

const FALLBACK = 'input, select, textarea, button, [tabindex]:not([tabindex="-1"])';

/**
 * Move focus off a focused reset button and into the control it belongs to.
 *
 * @param {?Element} button The reset button, still attached to the DOM.
 * @return {void}
 */
export function moveFocusFromReset( button ) {
	const doc = button?.ownerDocument;
	if ( ! doc || doc.activeElement !== button ) {
		return;
	}

	// The control is the head's parent: head → (left | right) → the button.
	const head = button.closest( '.sp-shaped-gallery-control-head' );
	const candidates = Array.from( head?.parentElement?.querySelectorAll( FALLBACK ) ?? [] ).filter(
		( el ) => ! el.disabled && ! el.classList.contains( 'sp-shaped-gallery-reset' )
	);

	// The control's own input (slider, number field) beats the head's device
	// switcher and unit chips, whose hidden menu items sit first in the DOM.
	const ordered = [ ...candidates.filter( ( el ) => ! head.contains( el ) ), ...candidates.filter( ( el ) => head.contains( el ) ) ];

	// focus() on a node that is not rendered is accepted and ignored, so keep going
	// until focus has actually moved.
	ordered.some( ( el ) => {
		el.focus();
		return doc.activeElement === el;
	} );
}
