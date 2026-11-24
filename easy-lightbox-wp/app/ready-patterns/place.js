/**
 * Ready Patterns — put blocks from the library into the canvas.
 *
 * Shared by a pattern's Insert and an Album Demo's "Use style", so the two land the
 * same way: appended, the last one selected, and focused.
 */
import { dispatch } from '@wordpress/data';

/**
 * Insert blocks, select the last, and give it DOM focus.
 *
 * The block-editor only draws the selected-block outline on `:focus` (see
 * `content.scss`), and the modal returns DOM focus to whatever opened it once it
 * unmounts — stealing focus back from the canvas right after `selectBlock` sets it.
 * So the block's own wrapper (found by the same `data-block` attribute the block
 * editor's own tab-nav code queries by) is re-focused once the modal's unmount has
 * settled. The canvas is an iframe on modern WP, so that document is checked first.
 *
 * @param {Array<Object>} blocks Blocks to insert; at least one.
 * @return {string} The selected block's client id.
 */
export function placeBlocks( blocks ) {
	const clientId = blocks[ blocks.length - 1 ].clientId;
	dispatch( 'core/block-editor' ).insertBlocks( blocks );
	dispatch( 'core/block-editor' ).selectBlock( clientId );

	setTimeout( () => {
		const selector = `[data-block="${ clientId }"]`;
		const canvas = document.querySelector( 'iframe[name="editor-canvas"]' );
		const node =
			canvas?.contentDocument?.querySelector( selector ) || document.querySelector( selector );
		if ( node ) {
			node.focus();
		}
	}, 0 );

	return clientId;
}
