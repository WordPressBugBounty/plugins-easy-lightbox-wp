/**
 * When a gallery block's `uniqueId` must be given up for a new one.
 *
 * Core's Duplicate and copy-and-paste copy every attribute, `uniqueId` included, so
 * the copy shares the original's id: one scoped stylesheet styles both (and in Pro,
 * Add Galleries can't tell two page galleries apart). ShapedGallery Pro's module,
 * unchanged, so a page edited in either build is repaired the same way. The block
 * that comes LATER in the document
 * takes a new id; the first keeps its own, so a page saved with two copies is
 * repaired by opening it, and nothing the first one is known by moves.
 *
 * Pure: it reads the block editor through the select object it is handed, so it is
 * tested without one.
 */

export const GALLERY_BLOCK = 'shaped-gallery/gallery';

/**
 * Blocks whose inner blocks belong to another post. The same synced pattern or
 * template part placed twice shows the SAME block twice, which is one block, not a
 * copy — so a gallery inside one is never renamed, nor taken for an original.
 *
 * @type {string[]}
 */
export const ENTITY_BLOCKS = [ 'core/block', 'core/template-part' ];

/**
 * Whether a block sits inside another post's blocks (a synced pattern, a template part).
 *
 * @param {Object} editor   `select( blockEditorStore )`.
 * @param {string} clientId Block client id.
 * @return {boolean} Whether it does.
 */
function insideEntity( editor, clientId ) {
	return ( editor.getBlockParentsByBlockName( clientId, ENTITY_BLOCKS ) || [] ).length > 0;
}

/**
 * Whether a gallery block keeps its `uniqueId` whatever else holds it.
 *
 * A password-protected gallery's password is stored under its id, and only there
 * once saved: a new id would leave the copy with no password at all, which renders
 * it to everyone. Such a copy keeps the shared id — it stays locked by the same
 * password — and stays out of Add Galleries until one of the two is changed.
 *
 * @param {?Object} attributes Block attributes.
 * @return {boolean} Whether the id must not change.
 */
export function keepsUniqueId( attributes ) {
	return 'password' === attributes?.advanced?.visibility?.mode;
}

/**
 * Whether another gallery block EARLIER in the document holds this block's id.
 *
 * @param {Object} editor   `select( blockEditorStore )`: getClientIdsWithDescendants,
 *                          getBlockName, getBlockAttributes, getBlockParentsByBlockName.
 * @param {string} clientId This block's client id.
 * @param {string} uniqueId This block's `uniqueId`.
 * @return {boolean} Whether this block is the copy.
 */
export function isLaterCopy( editor, clientId, uniqueId ) {
	if ( ! uniqueId || insideEntity( editor, clientId ) ) {
		return false;
	}

	for ( const id of editor.getClientIdsWithDescendants() ) {
		if ( id === clientId ) {
			return false;
		}
		if (
			GALLERY_BLOCK === editor.getBlockName( id ) &&
			uniqueId === editor.getBlockAttributes( id )?.uniqueId &&
			! insideEntity( editor, id )
		) {
			return true;
		}
	}

	return false;
}

/**
 * Whether a mounted gallery block should take a new `uniqueId`.
 *
 * @param {Object} editor   `select( blockEditorStore )`.
 * @param {string} clientId Block client id.
 * @param {string} uniqueId Its current `uniqueId`.
 * @return {boolean} Whether to renew it.
 */
export function shouldRenewUniqueId( editor, clientId, uniqueId ) {
	if ( ! uniqueId ) {
		return true;
	}

	return ! keepsUniqueId( editor.getBlockAttributes( clientId ) ) && isLaterCopy( editor, clientId, uniqueId );
}
