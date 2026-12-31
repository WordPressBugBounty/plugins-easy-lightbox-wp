/**
 * Shared React hooks.
 */
import { useEffect } from '@wordpress/element';
import { useRegistry, useSelect } from '@wordpress/data';
import { getRandomId } from '@shaped-gallery/controls';
import { shouldRenewUniqueId } from './unique-id';

/**
 * The block editor's store, by its registered name. Not `store` from
 * `@wordpress/block-editor`: this module is shared by every panel, and importing the
 * whole block-editor package here (Pro does) pulls it into each of them, unit tests
 * included, for one name.
 */
const BLOCK_EDITOR = 'core/block-editor';

/**
 * Ensure the block has a unique id attribute of its own.
 *
 * Read once, as the block mounts: a block with none gets one, and so does a copy
 * that arrived holding another block's (core's Duplicate and paste copy it) — see
 * `./unique-id`. The copy's new id is folded into the edit that made the copy, so
 * one Undo removes both.
 *
 * @param {Object}   props
 * @param {string}   props.uniqueId Current uniqueId attribute.
 * @param {string}   props.clientId Block client id.
 * @param {Function} props.setAttr  setAttributes.
 * @return {string} The unique id.
 */
export function useUniqueId( { uniqueId, clientId, setAttr } ) {
	const registry = useRegistry();

	useEffect( () => {
		const editor = registry.select( BLOCK_EDITOR );
		if ( ! shouldRenewUniqueId( editor, clientId, uniqueId ) ) {
			return;
		}
		if ( uniqueId ) {
			registry.dispatch( BLOCK_EDITOR ).__unstableMarkNextChangeAsNotPersistent();
		}
		setAttr( { uniqueId: 'sp-shaped-gallery-' + getRandomId() + '-' + ( clientId || '' ).slice( 0, 6 ) } );
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [] );
	return uniqueId;
}

/**
 * The canvas's preview device as WordPress stores it — the one reader; the device
 * switcher (`app/components/responsive`) is the one writer.
 *
 * `core/editor` owns it in the post AND site editors since WP 6.5 (this plugin
 * needs 6.8). The experimental preview-device selectors on
 * `core/edit-post` / `core/edit-site` it replaced are deprecated aliases that log
 * on every read, and a `useSelect` reads on every store change. Optional-chained:
 * a page builder or the widgets screen can mount the block with no `core/editor`
 * store, and Desktop is then the only answer.
 *
 * @param {Function} select `useSelect`'s `select`.
 * @return {('Desktop'|'Tablet'|'Mobile')} Active device.
 */
export function editorDeviceType( select ) {
	return select( 'core/editor' )?.getDeviceType?.() || 'Desktop';
}

/**
 * Current editor device preview, lowercased for the per-device attribute keys.
 *
 * @return {('desktop'|'tablet'|'mobile')} Active device.
 */
export function useDeviceType() {
	return useSelect( editorDeviceType, [] ).toLowerCase();
}
