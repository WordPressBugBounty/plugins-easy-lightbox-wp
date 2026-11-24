<?php
/**
 * A block that shows a saved gallery or album.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Blocks;

use ShapedPlugin\ShapedGallery\Frontend\Frontend;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Renders a gallery block whose `ref` names a saved `shaped_gallery` post.
 *
 * A reference holds no content of its own — every setting belongs to the post it
 * points at — so it renders exactly what the shortcode renders for that post, through
 * the shortcode itself: the same trash / draft / recursion guards, the same render
 * context (which tells an album which saved album it is), the same filter, the same
 * markup a page builder embed produces. Editing the saved album then updates every
 * page that places it, with no synchronisation step.
 *
 * Hooked on `shaped_gallery_pre_render`, which `Gallery::render()` fires before it
 * draws anything, so a block without `ref` (every block that existed before albums)
 * renders as it always did. Not core's `pre_render_block`: output returned there
 * skips every `render_block` filter, so core's Hide (and hiding per device) would
 * leave a placement on the page while hiding an inline gallery.
 *
 * ShapedGallery Pro's class. It takes over from the gallery-only placement this
 * build used to draw in `ProOnlyBlocks`: a placement of a saved album now renders
 * here too, as it does in Pro (§26).
 *
 * @since 1.2.4
 */
final class BlockReference {

	/**
	 * Block name.
	 *
	 * @var string
	 */
	const BLOCK = 'shaped-gallery/gallery';

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		add_filter( 'shaped_gallery_pre_render', array( $this, 'render_reference' ), 10, 2 );
	}

	/**
	 * Render a reference block as the referenced post's render.
	 *
	 * @param string|null         $pre_render   Output another filter already chose, or null.
	 * @param array<string,mixed> $parsed_block Parsed block.
	 * @return string|null
	 */
	public function render_reference( $pre_render, $parsed_block ) {
		if ( null !== $pre_render || ! is_array( $parsed_block ) || self::BLOCK !== ( $parsed_block['blockName'] ?? '' ) ) {
			return $pre_render;
		}

		$ref = self::ref_of( is_array( $parsed_block['attrs'] ?? null ) ? $parsed_block['attrs'] : array() );
		if ( $ref <= 0 ) {
			return $pre_render;
		}

		return do_shortcode( Frontend::shortcode_for( $ref ) );
	}

	/**
	 * The post a block references, 0 for a block that holds its own content.
	 *
	 * @param array<string,mixed> $attrs Raw block attributes.
	 * @return int
	 */
	public static function ref_of( array $attrs ): int {
		$ref = $attrs['ref'] ?? 0;

		return is_numeric( $ref ) ? max( 0, (int) $ref ) : 0;
	}
}
