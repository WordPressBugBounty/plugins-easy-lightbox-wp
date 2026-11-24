/**
 * Open a saved gallery or album for editing.
 *
 * In the post editor this is core's own in-editor navigation (WP 6.5+): the editor
 * switches to the saved post with a Back button, and unsaved changes to both are kept
 * and saved together. Anywhere that does not offer it (a page builder, an older
 * editor) the post opens in a new tab instead.
 *
 * Each navigation also notes where it came from (`cameFrom()`), so the post it opens
 * can offer the way back (ReturnBar): core's history holds that, but does not
 * expose it.
 *
 * **Never in place from an editor that opened on a new post.** `post-new.php`
 * boots the editor with `initialEdits` (the auto-draft's empty title and content,
 * `wp-admin/edit-form-blocks.php`), and core hands the SAME edits to every post it
 * navigates to afterwards: `setupEditor()` applies them to the opened gallery, which
 * then shows as an untitled empty post — and saving it, or the page with it, writes
 * the gallery empty. Saving the page first does not help, because the edits live
 * in the editor's props until a reload. So that session opens the post in a new
 * tab instead (`startedOnNewPost()`).
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useCallback } from '@wordpress/element';
import { galleryPostType } from './kinds';

/**
 * The classic edit screen of a saved gallery or album — the new-tab fallback.
 *
 * @param {number} postId Post id.
 * @return {string} URL ('' outside wp-admin).
 */
export function editUrlFor( postId ) {
	const adminUrl = ( 'undefined' !== typeof window && window.shaped_gallery_data?.adminUrl ) || '';
	return adminUrl ? `${ adminUrl }post.php?post=${ Number( postId ) }&action=edit` : '';
}

/**
 * Whether a URL is core's new-post screen.
 *
 * @param {string} pathname A location's path.
 * @return {boolean} Whether it is `wp-admin/post-new.php`.
 */
export function isNewPostScreen( pathname ) {
	return /\/post-new\.php$/.test( String( pathname || '' ) );
}

/**
 * The screen this editor session started on, read once when the bundle loads.
 *
 * Read at load and never again: core rewrites the address bar to `post.php` on
 * the first save, but the editor keeps its `initialEdits` until the page reloads,
 * so the screen the session STARTED on is the one that decides.
 */
const STARTED_ON_NEW_POST = 'undefined' !== typeof window && isNewPostScreen( window.location?.pathname );

/**
 * Whether this editor session began on `post-new.php` (see the file doc).
 *
 * @return {boolean} Whether in-place navigation would carry the new post's edits.
 */
export function startedOnNewPost() {
	return STARTED_ON_NEW_POST;
}

/** Opened post id => the post it was opened from, `{ postId, postType }`. */
const trail = new Map();

/**
 * The post the editor came from to open this one, when it was opened here.
 *
 * @param {number} postId Post id now open.
 * @return {?{postId: number, postType: string}} Where it was opened from.
 */
export function cameFrom( postId ) {
	return trail.get( Number( postId ) ) || null;
}

/** The last post opened in place, and the post it was opened from. */
let lastOpened = null;

/**
 * The post opened in place from `postId`, once: an album coming back to the editor
 * re-selects the cover the user left from. Read once, so a later visit to the same
 * album starts clean.
 *
 * @param {number} postId Post id now open.
 * @return {number} The post opened from it, or 0.
 */
export function takeReturn( postId ) {
	if ( ! lastOpened || lastOpened.from !== Number( postId ) ) {
		return 0;
	}
	const opened = lastOpened.opened;
	lastOpened = null;
	return opened;
}

/**
 * @return {Function} `( postId, editUrl ) => void`.
 */
export default function useOpenSaved() {
	const { navigate, fromId, fromType } = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		return {
			navigate: select( blockEditorStore ).getSettings()?.onNavigateToEntityRecord,
			fromId: Number( editor?.getCurrentPostId?.() || 0 ),
			fromType: String( editor?.getCurrentPostType?.() || '' ),
		};
	}, [] );

	return useCallback(
		( postId, editUrl = '' ) => {
			if ( 'function' === typeof navigate && ! startedOnNewPost() ) {
				if ( fromId ) {
					trail.set( Number( postId ), { postId: fromId, postType: fromType } );
					lastOpened = { from: fromId, opened: Number( postId ) };
				}
				navigate( { postId: Number( postId ), postType: galleryPostType() } );
				return;
			}
			if ( editUrl ) {
				window.open( editUrl, '_blank', 'noopener,noreferrer' );
			}
		},
		[ navigate, fromId, fromType ]
	);
}
