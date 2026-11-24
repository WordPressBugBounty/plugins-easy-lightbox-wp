/**
 * While a cover is selected, the block toolbar's leading block icon goes back to the
 * album — the way core's parent-block icon selects the parent of a real child block.
 *
 * A cover is not a child block (useAlbumTiles), so core draws no parent selector for
 * it, and the icon it does draw is the album's block switcher: a focusable menu
 * toggle labelled with the block's title ("Album"). It is the one control that
 * already names the album, so while a cover holds the toolbar it selects the album
 * instead of opening the switcher's menu; with no cover selected (this hook not
 * mounted) it is core's switcher, untouched.
 *
 * Core has no API to change what that icon does, so the click is caught on the
 * document in the capture phase — before React's root listener, so the menu never
 * opens — and only for that one toggle inside the block toolbar. Nothing is drawn or
 * changed in core's markup. A keyboard press on the toggle (Enter, Space) is a click
 * too; Arrow Down still opens the menu, as core's dropdowns do.
 */
import { useEffect, useRef } from '@wordpress/element';

/** Core's block switcher toggle: the block icon at the start of the block toolbar. */
export const BLOCK_ICON = '.block-editor-block-toolbar .block-editor-block-switcher .components-dropdown-menu__toggle';

/**
 * @param {Function} onSelect Called instead of opening the switcher: select the album.
 */
export default function useBlockIconSelectsAlbum( onSelect ) {
	// The listener is added once; the latest callback is read when it fires.
	const latest = useRef( onSelect );
	useEffect( () => {
		latest.current = onSelect;
	} );

	useEffect( () => {
		const doc = window.document;
		const handle = ( event ) => {
			if ( ! event.target?.closest?.( BLOCK_ICON ) ) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			latest.current();
		};
		doc.addEventListener( 'click', handle, true );
		return () => doc.removeEventListener( 'click', handle, true );
	}, [] );
}
