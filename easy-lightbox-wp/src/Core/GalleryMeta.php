<?php
/**
 * Derived gallery meta, kept in step with the saved block content.
 *
 * @package ShapedPlugin\ShapedGallery
 */

namespace ShapedPlugin\ShapedGallery\Core;

use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryAttributesFactory;
use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryOptions;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Recomputes `_shaped_gallery_layout` / `_shaped_gallery_item_count` from `post_content`
 * whenever a gallery is saved.
 *
 * The block attributes are the source of truth; these two meta values are a *cache*
 * that exists so the Manage Galleries screen can list dozens of galleries without
 * parsing dozens of block trees. Deriving them here — on `save_post`, from the content
 * that was actually stored — means every writer stays in sync automatically: the
 * native block editor (core's REST route), the plugin's own `/galleries` route,
 * `wp_insert_post()` in a migration, an import, a duplicate.
 *
 * The alternative, each writer remembering to update the meta itself, is what produced
 * a stale layout column the moment a second writer existed.
 */
class GalleryMeta {

	/**
	 * Meta key holding the gallery's layout id.
	 *
	 * @var string
	 */
	const LAYOUT_KEY = '_shaped_gallery_layout';

	/**
	 * Meta key holding the gallery's item count.
	 *
	 * @var string
	 */
	const COUNT_KEY = '_shaped_gallery_item_count';

	/**
	 * Meta key holding what the post is: a gallery of media, or an album of galleries.
	 *
	 * Derived like the other two, and for the same reason: the list screens and the
	 * album editor's pickers filter on it, and a query cannot read a block attribute.
	 * A post saved before albums existed has no row, which every reader treats as a
	 * gallery. ShapedGallery Pro writes the same key with the same values, so a site
	 * moving between the builds keeps its Albums tab without a migration (§1b, §26).
	 *
	 * @since 1.2.4
	 * @var string
	 */
	const KIND_KEY = '_shaped_gallery_kind';

	/**
	 * The provider whose items are saved galleries — what makes a block an album.
	 *
	 * Spelled here rather than read off the provider class so the kind can be derived
	 * (on save, in a migration) without the provider being registered. ShapedGallery
	 * Pro's constant, name and value alike (§26).
	 *
	 * @var string
	 */
	const ALBUM_PROVIDER = 'galleries';

	/**
	 * Kind value: a gallery of media.
	 *
	 * @var string
	 */
	const KIND_GALLERY = 'gallery';

	/**
	 * Kind value: an album of saved galleries.
	 *
	 * @var string
	 */
	const KIND_ALBUM = 'album';

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_action( 'save_post_' . PostType::POST_TYPE, array( $this, 'sync' ), 20, 2 );
	}

	/**
	 * Recompute the cached meta for one gallery.
	 *
	 * @param int      $post_id Post id.
	 * @param \WP_Post $post    Post object.
	 * @return void
	 */
	public function sync( $post_id, $post ): void {
		$post_id = absint( $post_id );
		if ( ! $post_id || ! $post instanceof \WP_Post ) {
			return;
		}
		// Revisions and autosaves are separate posts; the parent's meta is authoritative.
		if ( wp_is_post_revision( $post_id ) || wp_is_post_autosave( $post_id ) ) {
			return;
		}

		$attributes = self::gallery_attributes( (string) $post->post_content );

		update_post_meta( $post_id, self::LAYOUT_KEY, self::layout_of( $attributes ) );
		update_post_meta( $post_id, self::COUNT_KEY, self::count_of( $attributes ) );
		update_post_meta( $post_id, self::KIND_KEY, self::kind_of( $attributes ) );
	}

	/**
	 * The gallery block's attributes inside serialized block markup.
	 *
	 * Returns the FIRST gallery block: a gallery post holds one (the inserter is
	 * narrowed to it), and the shortcode renders whatever `do_blocks()` finds, so the
	 * first block is what the list table is describing.
	 *
	 * @param string $content Serialized block markup.
	 * @return array<string,mixed> Raw block attributes (empty when none found).
	 */
	public static function gallery_attributes( string $content ): array {
		if ( '' === trim( $content ) || ! function_exists( 'parse_blocks' ) ) {
			return array();
		}

		foreach ( parse_blocks( $content ) as $block ) {
			if ( 'shaped-gallery/gallery' === ( $block['blockName'] ?? '' ) ) {
				return is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
			}
		}

		return array();
	}

	/**
	 * The `uniqueId` of every gallery block in serialized block markup, at any depth.
	 *
	 * {@see gallery_attributes()} answers for the first block only, which describes a
	 * post for the list table but cannot decide whether a post HOLDS a given gallery:
	 * a page carries several, a saved gallery can be given a second, and either may
	 * sit inside Columns or Group. A security decision keyed by `uniqueId` (who owns a
	 * password, whose post password locks a pagination context) asks this instead.
	 *
	 * The ids are read through core's parser, so any JSON spelling core accepts —
	 * spaces after the colon, escapes — is the same id, and sanitized exactly as the
	 * password gate sanitizes them, so the two compare like for like.
	 *
	 * @since 1.2.4
	 *
	 * @param string $content Serialized block markup.
	 * @return string[] Sanitized ids, empty ones dropped; may repeat.
	 */
	public static function unique_ids( string $content ): array {
		if ( '' === trim( $content ) || ! function_exists( 'parse_blocks' ) ) {
			return array();
		}

		return self::collect_unique_ids( parse_blocks( $content ) );
	}

	/**
	 * Walk a parsed block tree for {@see unique_ids()}.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return string[]
	 */
	private static function collect_unique_ids( array $blocks ): array {
		$ids = array();

		foreach ( $blocks as $block ) {
			if ( 'shaped-gallery/gallery' === ( $block['blockName'] ?? '' ) ) {
				$raw = $block['attrs']['uniqueId'] ?? '';
				$id  = is_string( $raw ) ? sanitize_html_class( $raw ) : '';
				if ( '' !== $id ) {
					$ids[] = $id;
				}
			}

			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$ids = array_merge( $ids, self::collect_unique_ids( $block['innerBlocks'] ) );
			}
		}

		return $ids;
	}

	/**
	 * Layout id from block attributes, validated against the layout allow-list.
	 *
	 * A saved block usually omits attributes equal to their default, so an absent
	 * `layout` means "the default layout", not "no layout".
	 *
	 * @param array<string,mixed> $attributes Raw block attributes.
	 * @return string
	 */
	public static function layout_of( array $attributes ): string {
		$default = (string) ( GalleryAttributesFactory::defaults()['layout'] ?? 'justified' );
		$layout  = isset( $attributes['layout'] ) ? sanitize_key( (string) $attributes['layout'] ) : '';

		return in_array( $layout, GalleryOptions::LAYOUTS, true ) ? $layout : $default;
	}

	/**
	 * Item count from block attributes.
	 *
	 * @param array<string,mixed> $attributes Raw block attributes.
	 * @return int
	 */
	public static function count_of( array $attributes ): int {
		return is_array( $attributes['items'] ?? null ) ? count( $attributes['items'] ) : 0;
	}

	/**
	 * A block's provider id, read the way the renderer reads it.
	 *
	 * `GalleryOptions::normalize()` passes the stored value through `sanitize_key()`
	 * before choosing a provider, so `"Galleries"` draws an album. Every check of
	 * what a block IS reads the provider here, the same way: an exact comparison on
	 * the raw value let such a block render as an album while skipping the album
	 * gate, the password-album refusal and the album clamps.
	 *
	 * @param array<string,mixed> $attributes Raw block attributes.
	 * @return string Provider id, '' when absent or not a string.
	 */
	public static function provider_of( array $attributes ): string {
		$provider = $attributes['provider'] ?? '';

		return is_string( $provider ) ? sanitize_key( $provider ) : '';
	}

	/**
	 * Kind from block attributes: an album when its items are saved galleries.
	 *
	 * @since 1.2.4
	 *
	 * @param array<string,mixed> $attributes Raw block attributes.
	 * @return string self::KIND_ALBUM or self::KIND_GALLERY.
	 */
	public static function kind_of( array $attributes ): string {
		return self::ALBUM_PROVIDER === self::provider_of( $attributes ) ? self::KIND_ALBUM : self::KIND_GALLERY;
	}

	/**
	 * Whether a saved post is an album, read from its content rather than any meta
	 * cache, so a post saved before albums existed still answers.
	 *
	 * @since 1.2.4
	 *
	 * @param \WP_Post $post Saved gallery or album.
	 * @return bool
	 */
	public static function is_album( \WP_Post $post ): bool {
		return self::KIND_ALBUM === self::kind_of( self::gallery_attributes( (string) $post->post_content ) );
	}
}
