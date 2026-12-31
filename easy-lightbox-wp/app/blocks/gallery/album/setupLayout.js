/**
 * Whether a new Album still has its layout to choose.
 *
 * A Gallery opens on the layout picker while it is empty, and an Album just
 * inserted does the same (`AlbumSetup`): layout first, then its galleries. Every
 * Album being set up is empty, though, so emptiness cannot say whether its layout
 * has been chosen — and an Album Demo's "Use style" (Ready Patterns) inserts one
 * whose design, layout included, is the demo's, which a picker in front of it would
 * second-guess. So the setups whose layout is settled are named here, by client id:
 * the demo's on insert, any other once its picker is applied. A setup remounted
 * after Apply (a block moved, the code editor toggled) then does not ask again.
 *
 * Held for the editor session only, as the Gallery's own "picker showing" is: a
 * setup reloaded before its galleries were added opens on the picker again, with
 * its stored layout selected, so Apply keeps what it was.
 */

/** @type {Set<string>} Client ids of the setups whose layout is settled. */
const settled = new Set();

/**
 * Mark a setup's layout as chosen.
 *
 * @param {string} clientId Block client id.
 */
export function settleLayout( clientId ) {
	if ( clientId ) {
		settled.add( clientId );
	}
}

/**
 * Whether a setup opens on the layout picker: a new Album whose layout is still
 * open. Never a placement of a deleted post (`missing`), which has an album to
 * replace, not a design to start.
 *
 * @param {string}  clientId  Block client id.
 * @param {boolean} [missing] Whether the setup stands in for a deleted placement.
 * @return {boolean} Whether to show the picker first.
 */
export function opensOnPicker( clientId, missing = false ) {
	return ! missing && ! settled.has( clientId );
}
