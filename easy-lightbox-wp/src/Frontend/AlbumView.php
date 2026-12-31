<?php
/**
 * An album's open gallery.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Frontend;

use ShapedPlugin\ShapedGallery\Blocks\BlockReference;
use ShapedPlugin\ShapedGallery\Blocks\BlockTypes\Gallery;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryOptions;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Providers\GalleriesProvider;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Replaces ONE album with one of its galleries when the URL asks for it
 * (`?sg_album=<album>/<gallery>`, see {@see AlbumLink}).
 *
 * Server-side, on a full page load: the gallery is rendered by the shortcode exactly
 * as anywhere else, so its markup, its lightbox, its scripts and its password form
 * are the ordinary ones, and the page's own blocks around the album are untouched. A
 * gallery injected into the page by script afterwards would not be — the frontend
 * runtimes initialize once, on load.
 *
 * Every refusal falls back to the album's covers rather than an error: a stale link,
 * a gallery since removed from the album, unpublished or made private, an album that
 * is itself locked. The album's own gate has to win — opening a gallery must never be
 * a way around an album's lock.
 *
 * Also gives each album's block an anchor id once per page, so a cover link and the
 * back link both land on the album rather than at the top of a long page.
 *
 * ShapedGallery Pro's class. Where Pro asks its licence gate, this build asks the
 * one visibility gate, which also refuses what the capability map denies (§26) — so
 * a Pro password album can never be opened here by way of one of its galleries.
 *
 * @since 1.2.4
 */
final class AlbumView {

	/**
	 * Album ids that have already been given their anchor on this page.
	 *
	 * @var array<int,bool>
	 */
	private static array $anchored = array();

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		// The block's own pre-render seam, not core's `pre_render_block`: output given
		// there skips the `render_block` filters, core's Hide among them.
		add_filter( 'shaped_gallery_pre_render', array( $this, 'render_open_gallery' ), 10, 2 );
		add_filter( 'render_block_' . BlockReference::BLOCK, array( $this, 'anchor_album' ), 10, 2 );
	}

	/**
	 * Render the requested gallery in place of the album block it belongs to.
	 *
	 * @param string|null         $pre_render   Output another filter already chose, or null.
	 * @param array<string,mixed> $parsed_block Parsed block.
	 * @return string|null
	 */
	public function render_open_gallery( $pre_render, $parsed_block ) {
		if ( null !== $pre_render || ! is_array( $parsed_block ) || ! self::is_album_block( $parsed_block ) ) {
			return $pre_render;
		}

		$request = AlbumLink::requested();
		$album   = Gallery::current_render_context_id();
		if ( null === $request || $album <= 0 || null === AlbumLink::pick( array( get_post( $album ) ), $request['album'] ) ) {
			return $pre_render;
		}

		$album_attrs = GalleryOptions::normalize( $parsed_block['attrs'] );
		if ( ! self::album_is_open( $album_attrs ) ) {
			return $pre_render;
		}

		$gallery = self::requested_gallery( $album_attrs['items'], $request['gallery'] );
		$entry   = null !== $gallery ? self::entry( $album_attrs['items'], (int) $gallery->ID ) : null;
		if ( null === $gallery || null === $entry || ! Frontend::is_viewable( $gallery ) || GalleryMeta::is_album( $gallery ) ) {
			return $pre_render;
		}

		$gallery_attrs = GalleryOptions::normalize( GalleryMeta::gallery_attributes( (string) $gallery->post_content ) );
		$blocked       = GalleryVisibility::blocked_by( $gallery_attrs );
		if ( GalleryVisibility::PRIVATE_MODE === $blocked ) {
			return $pre_render;
		}

		$body = do_shortcode( Frontend::shortcode_for( (int) $gallery->ID ) );
		if ( '' === trim( $body ) ) {
			return $pre_render;
		}

		if ( ! is_admin() ) {
			wp_enqueue_style( 'shaped-gallery-style' );
		}

		// The body is the password form under either lock (the shortcode draws core's
		// for a post password), so the heading above it keeps the same things back.
		$locked = GalleryVisibility::PASSWORD_MODE === $blocked || GalleryVisibility::post_locked( $gallery );

		return $this->view_markup( $album, $album_attrs, $entry, $gallery, $body, $parsed_block['attrs'], $locked );
	}

	/**
	 * Give an album's block an anchor id, the first time that album renders.
	 *
	 * Set on the block's own wrapper rather than added as an element beside it, so
	 * the page layout around the album is unchanged. An author's own CSS id wins.
	 *
	 * @param string              $html  Rendered block.
	 * @param array<string,mixed> $block Parsed block.
	 * @return string
	 */
	public function anchor_album( $html, $block ) {
		if ( ! is_string( $html ) || '' === $html || ! is_array( $block ) || ! self::is_album_block( $block ) ) {
			return $html;
		}

		$album = Gallery::current_render_context_id();
		if ( $album <= 0 || isset( self::$anchored[ $album ] ) || ! class_exists( '\WP_HTML_Tag_Processor' ) ) {
			return $html;
		}

		$tags = new \WP_HTML_Tag_Processor( $html );
		if ( ! $tags->next_tag() || null !== $tags->get_attribute( 'id' ) ) {
			return $html;
		}

		$tags->set_attribute( 'id', self::claim_anchor( $album ) );

		return $tags->get_updated_html();
	}

	/**
	 * The album's anchor id, the first time it is asked for on this page; '' after.
	 *
	 * Ids are unique per document, and the same album can be placed twice.
	 *
	 * @param int $album Album post id.
	 * @return string
	 */
	private static function claim_anchor( int $album ): string {
		if ( isset( self::$anchored[ $album ] ) ) {
			return '';
		}

		self::$anchored[ $album ] = true;

		return AlbumLink::anchor( $album );
	}

	/**
	 * Whether a parsed block is an album holding its own entries (not a reference
	 * to one, which renders through the shortcode and reaches here as the album's
	 * own block).
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @return bool
	 */
	private static function is_album_block( array $block ): bool {
		if ( BlockReference::BLOCK !== ( $block['blockName'] ?? '' ) || ! is_array( $block['attrs'] ?? null ) ) {
			return false;
		}

		return GalleryMeta::KIND_ALBUM === GalleryMeta::kind_of( $block['attrs'] ) && 0 === BlockReference::ref_of( $block['attrs'] );
	}

	/**
	 * Whether the album itself may be shown to this request — not behind its own
	 * private or password gate, and nothing about it this build must refuse
	 * ({@see GalleryVisibility::blocked_by()}).
	 *
	 * @param array<string,mixed> $album_attrs Normalized album attributes.
	 * @return bool
	 */
	private static function album_is_open( array $album_attrs ): bool {
		return GalleryVisibility::is_viewable( $album_attrs );
	}

	/**
	 * The gallery a link part names, among this album's own galleries.
	 *
	 * Never a site-wide lookup: the part only has to tell the album's galleries
	 * apart, and one batched read fetches them all.
	 *
	 * @param array<int,mixed> $entries Album items.
	 * @param string           $part    The gallery's part of the link.
	 * @return \WP_Post|null
	 */
	private static function requested_gallery( array $entries, string $part ): ?\WP_Post {
		$ids = array();
		foreach ( $entries as $entry ) {
			if ( is_array( $entry ) && isset( $entry['id'] ) && is_numeric( $entry['id'] ) && (int) $entry['id'] > 0 ) {
				$ids[] = (int) $entry['id'];
			}
		}
		if ( ! $ids ) {
			return null;
		}

		_prime_post_caches( $ids, false, true );

		return AlbumLink::pick( array_map( 'get_post', $ids ), $part );
	}

	/**
	 * The album's entry for a gallery.
	 *
	 * @param array<int,mixed> $entries Album items.
	 * @param int              $gallery Gallery post id.
	 * @return array<string,mixed>|null
	 */
	private static function entry( array $entries, int $gallery ): ?array {
		foreach ( $entries as $entry ) {
			if ( is_array( $entry ) && isset( $entry['id'] ) && is_numeric( $entry['id'] ) && (int) $entry['id'] === $gallery ) {
				return $entry;
			}
		}

		return null;
	}

	/**
	 * The open gallery, framed by a way back to the album and the album's own
	 * heading for it.
	 *
	 * Heading text follows the covers: the album's title for the gallery, else the
	 * gallery's own; the description and the count show when the album shows them
	 * on its covers. Above a password form they follow the locked cover too: the
	 * gallery's count and its own description stay behind the lock, and only a
	 * description the album gives it shows.
	 *
	 * @param int                 $album       Album post id.
	 * @param array<string,mixed> $album_attrs Normalized album attributes.
	 * @param array<string,mixed> $entry       The album's entry for this gallery.
	 * @param \WP_Post            $gallery     Gallery post.
	 * @param string              $body        The gallery's rendered markup.
	 * @param array<string,mixed> $raw_attrs   The album block's raw attributes.
	 * @param bool                $locked      Whether the gallery is behind a password this request has not given.
	 * @return string
	 */
	private function view_markup( int $album, array $album_attrs, array $entry, \WP_Post $gallery, string $body, array $raw_attrs, bool $locked ): string {
		$album_post  = get_post( $album );
		$album_title = $album_post instanceof \WP_Post ? trim( (string) $album_post->post_title ) : '';
		$back_label  = '' !== $album_title
			/* translators: %s: album title. */
			? sprintf( __( 'Back to %s', 'easy-lightbox-wp' ), $album_title )
			: __( 'Back to album', 'easy-lightbox-wp' );

		$title = trim( (string) ( $entry['title'] ?? '' ) );
		if ( '' === $title ) {
			$title = '' !== $gallery->post_title ? $gallery->post_title : __( 'Untitled Gallery', 'easy-lightbox-wp' );
		}

		$content = $album_attrs['content'];
		$details = '';

		if ( ! empty( $content['imageMeta'] ) && ! $locked ) {
			$count    = GalleryMeta::count_of( GalleryMeta::gallery_attributes( (string) $gallery->post_content ) );
			$details .= sprintf(
				'<p class="sp-shaped-album-view__meta">%s</p>',
				esc_html(
					sprintf(
						/* translators: %s: number of items in the gallery. */
						_n( '%s photo', '%s photos', $count, 'easy-lightbox-wp' ),
						number_format_i18n( $count )
					)
				)
			);
		}

		if ( ! empty( $content['imageDescription'] ) ) {
			$description = trim( (string) ( $entry['description'] ?? '' ) );
			if ( '' === $description && ! $locked ) {
				$description = GalleriesProvider::description( $gallery );
			}
			if ( '' !== $description ) {
				$details .= sprintf( '<p class="sp-shaped-album-view__desc">%s</p>', esc_html( $description ) );
			}
		}

		// The album block's alignment, so the gallery inside keeps the width the
		// album had. `align` defaults to wide and a default is not serialized, so an
		// absent value means wide (see GalleryAttributesFactory::get_alignment_attribute()).
		$align   = isset( $raw_attrs['align'] ) ? sanitize_html_class( (string) $raw_attrs['align'] ) : 'wide';
		$classes = 'sp-shaped-album-view' . ( '' !== $align ? ' align' . $align : '' );
		$anchor  = self::claim_anchor( $album );

		return sprintf(
			'<div class="%1$s"%2$s><nav class="sp-shaped-album-view__nav" aria-label="%3$s"><a class="sp-shaped-album-view__back" href="%4$s"><span class="sp-shaped-album-view__arrow" aria-hidden="true">&larr;</span> %5$s</a></nav><header class="sp-shaped-album-view__header"><h2 class="sp-shaped-album-view__title">%6$s</h2>%7$s</header>%8$s</div>',
			esc_attr( $classes ),
			'' !== $anchor ? ' id="' . esc_attr( $anchor ) . '"' : '',
			esc_attr__( 'Album', 'easy-lightbox-wp' ),
			esc_url( AlbumLink::back_url( $album ) ),
			esc_html( $back_label ),
			esc_html( $title ),
			$details,
			$body
		);
	}
}
