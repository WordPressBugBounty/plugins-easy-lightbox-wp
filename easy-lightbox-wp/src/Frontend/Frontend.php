<?php
/**
 * Frontend: shortcode + conditional asset loading.
 *
 * @package ShapedPlugin\ShapedGallery
 */

namespace ShapedPlugin\ShapedGallery\Frontend;

use ShapedPlugin\ShapedGallery\Blocks\BlockTypes\Gallery;
use ShapedPlugin\ShapedGallery\Blocks\ProOnlyBlocks;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Core\PostType;
use ShapedPlugin\ShapedGallery\Core\ProFeatures;
use ShapedPlugin\ShapedGallery\Modules\Albums;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Registers the `[shaped_gallery id="X"]` shortcode — the reusable gallery's public
 * placement mechanism.
 *
 * Rendering reuses the block's `render_callback` via `do_blocks()`, so a shortcode and
 * an inline block produce byte-identical markup, CSS and runtime, and editing the
 * gallery updates every page that embeds it with no synchronisation step: the pages
 * store a reference (the id), never a copy of the gallery.
 */
class Frontend {

	/**
	 * The shortcode tag (fixed — stored in user content, see CLAUDE.md §2).
	 *
	 * @var string
	 */
	const TAG = 'shaped_gallery';

	/**
	 * Gallery ids currently being rendered, used as a recursion guard.
	 *
	 * A gallery whose own content contains its shortcode — trivially achievable by
	 * pasting the shortcode into a gallery's caption — would otherwise recurse
	 * until the request died with a memory error.
	 *
	 * @var array<int,bool>
	 */
	private static array $rendering = array();

	/**
	 * The gallery whose password form is being drawn, and the page it returns to.
	 *
	 * Set only for the length of one {@see get_the_password_form()} call, so the
	 * permalink filter answers for that one post and that one call.
	 *
	 * @var array{id:int,url:string}|null
	 */
	private static ?array $password_return = null;

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_shortcode( self::TAG, array( $this, 'render_shortcode' ) );
		// Last, so the page being viewed is the answer whatever ran before it.
		add_filter( 'post_type_link', array( $this, 'password_return_link' ), PHP_INT_MAX, 2 );
	}

	/**
	 * The permanent shortcode for a gallery.
	 *
	 * The ONE place the shortcode string is built. The editor sidebar, the Manage
	 * Galleries table, the REST responses and the "gallery saved" notice all read it,
	 * so the string a user copies can never drift from the tag actually registered.
	 * It depends on nothing but the post id, which is why it survives every edit and
	 * only dies with the gallery itself.
	 *
	 * @param int $gallery_id Gallery post id.
	 * @return string
	 */
	public static function shortcode_for( int $gallery_id ): string {
		return sprintf( '[%s id="%d"]', self::TAG, $gallery_id );
	}

	/**
	 * Whether the current request may be shown this saved gallery or album.
	 *
	 * A trashed post renders for nobody — it is deleted as far as the site is
	 * concerned. Anything not published (draft, pending, scheduled, private) renders
	 * only for someone who could edit it, so an author previewing a page sees the
	 * gallery they are still working on.
	 *
	 * The ONE statement of that rule: the shortcode applies it to what it renders, and
	 * an album applies it to every gallery it lists, so a gallery a visitor cannot open
	 * is never offered to them as a cover either. ShapedGallery Pro's method.
	 *
	 * @since 1.2.4
	 *
	 * @param \WP_Post $post Candidate post.
	 * @return bool
	 */
	public static function is_viewable( \WP_Post $post ): bool {
		if ( PostType::POST_TYPE !== $post->post_type || 'trash' === $post->post_status ) {
			return false;
		}

		return 'publish' === $post->post_status || current_user_can( 'edit_post', $post->ID );
	}

	/**
	 * Render the [shaped_gallery id="X"] shortcode.
	 *
	 * @param array|string $atts Shortcode attributes.
	 * @return string
	 */
	public function render_shortcode( $atts ): string {
		$atts = shortcode_atts( array( 'id' => 0 ), $atts, self::TAG );
		$id   = absint( $atts['id'] );
		if ( ! $id ) {
			return '';
		}

		$post = get_post( $id );
		if ( ! $post || ! self::is_viewable( $post ) ) {
			return '';
		}

		if ( isset( self::$rendering[ $id ] ) ) {
			return '';
		}

		/*
		 * A WordPress post password, before anything renders. Answered here because
		 * every saved gallery and album reaches a page through this method — a
		 * placement, a page-builder widget, an album's open gallery — so the lock
		 * cannot be open on one of them and closed on another. Core's own form, so
		 * core's `wp-postpass_*` cookie unlocks it exactly as it unlocks a post. Nothing
		 * of the gallery renders behind it: no markup, no `shaped_gallery_shortcode_output`
		 * filter, and no Ajax window context is minted.
		 *
		 * A saved ALBUM with a post password is refused outright instead (§26):
		 * password-protected albums are a ShapedGallery Pro feature, so this build
		 * shows no form that would open one. Read off `post_password` itself, not
		 * core's verdict, so a visitor who holds the cookie from Pro's days gets no
		 * further than one who does not.
		 */

		/*
		 * The Albums module first: an album the site switched off is hidden whatever
		 * else is true of it — and the password form below would otherwise be
		 * returned before the block's own gate (AlbumGate) ever runs, telling a
		 * visitor an album is there. Read only while the module is off.
		 */
		if ( ! Albums::is_enabled() && GalleryMeta::is_album( $post ) ) {
			return ProOnlyBlocks::refusal( ProOnlyBlocks::MODULE_OFF );
		}

		if ( '' !== (string) $post->post_password && ProFeatures::is_locked( 'albumPasswordVisibility' ) && GalleryMeta::is_album( $post ) ) {
			return ProOnlyBlocks::refusal( ProOnlyBlocks::POST_PASSWORD );
		}

		if ( GalleryVisibility::post_locked( $post ) ) {
			if ( ! is_admin() ) {
				wp_enqueue_style( 'shaped-gallery-style' );
			}

			return '<div class="sp-shaped-gallery-password">' . self::password_form( $post ) . '</div>';
		}

		self::$rendering[ $id ] = true;

		try {
			// Tell the block which gallery post it is being rendered for, so it can
			// fall back to a correct `galleryId` when its own stored attribute is
			// unset (the CPT's post_content was written before the post had an id).
			Gallery::push_render_context_id( $id );

			// do_blocks() runs the same shaped-gallery/gallery render_callback that
			// the block editor uses — single render path, guaranteed parity. It also
			// enqueues the gallery's assets from inside render(), so a page carrying
			// no shortcode loads none of them.
			$html = do_blocks( $post->post_content );
		} finally {
			Gallery::pop_render_context_id();
			unset( self::$rendering[ $id ] );
		}

		/**
		 * Filters the rendered output of one gallery shortcode.
		 *
		 * @since 1.0.0
		 *
		 * @param string   $html    Rendered gallery markup.
		 * @param int      $id      Gallery post id.
		 * @param \WP_Post $gallery The gallery post.
		 */
		return (string) apply_filters( 'shaped_gallery_shortcode_output', $html, $id, $post );
	}

	/**
	 * Core's password form for a gallery, set to return the visitor to this page.
	 *
	 * Since WordPress 6.8 the form posts a `redirect_to` of the protected post's own
	 * permalink, and wp-login.php sends the visitor there once the cookie is set. A
	 * gallery post has no public page, so that permalink is a 404: the password is
	 * accepted and the visitor is left on an error page. For the length of this one
	 * call the gallery's permalink is the page being viewed instead, which also lets
	 * core's "Invalid password." notice (it compares the referrer with the same
	 * permalink) show after a wrong password on that page.
	 *
	 * With no page to name (a REST or ajax render with no post) the form is core's
	 * as it stands.
	 *
	 * @param \WP_Post $post Locked gallery or album.
	 * @return string
	 */
	private static function password_form( \WP_Post $post ): string {
		$page = PageUrl::absolute( PageUrl::current() );
		if ( '' === $page ) {
			return get_the_password_form( $post );
		}

		self::$password_return = array(
			'id'  => (int) $post->ID,
			'url' => $page,
		);

		try {
			return get_the_password_form( $post );
		} finally {
			self::$password_return = null;
		}
	}

	/**
	 * The page being viewed, as the permalink of the gallery whose password form is
	 * being drawn ({@see self::password_form()}); every other link as it was.
	 *
	 * @param string   $link Permalink.
	 * @param \WP_Post $post Post the permalink is for.
	 * @return string
	 */
	public function password_return_link( $link, $post ) {
		if ( null === self::$password_return || ! $post instanceof \WP_Post || self::$password_return['id'] !== (int) $post->ID ) {
			return $link;
		}

		return self::$password_return['url'];
	}
}
