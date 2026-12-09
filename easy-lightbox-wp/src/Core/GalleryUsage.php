<?php
/**
 * Where saved galleries and albums are shown.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Core;

use ShapedPlugin\ShapedGallery\Blocks\BlockReference;
use ShapedPlugin\ShapedGallery\Frontend\Frontend;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * The saved galleries and albums a post shows, and the posts that can show them.
 *
 * ShapedGallery Pro's class of the same name. This build carries the one question
 * a page's albums need answered on save — which saved posts does this content place?
 * ({@see self::shown_in()}, Pro's method) — for {@see AlbumNaming} and
 * {@see \ShapedPlugin\ShapedGallery\Rest\AlbumEdits}. Not Pro's usage scan (`of()`,
 * `scan()`, `albums_holding()`): that serves the Trash's usage notes, which this
 * build leaves out (§26).
 *
 * {@see self::host_types()} is Pro's `PageGalleries::post_types()`, kept here
 * because this build has no `PageGalleries`: page galleries are a Pro feature
 * (Add Galleries' On Pages is a lock), and Pro's list also passes through a filter
 * named for them. The list itself is Pro's, so a placed album behaves the same in
 * both builds.
 *
 * @since 1.2.5
 */
final class GalleryUsage {

	/**
	 * The saved galleries a post's content shows, each once.
	 *
	 * @param string $content Post content.
	 * @return int[]
	 */
	public static function shown_in( string $content ): array {
		$ids = self::placed( parse_blocks( $content ) );

		if ( false !== strpos( $content, '[' . Frontend::TAG ) && preg_match_all( '/' . get_shortcode_regex( array( Frontend::TAG ) ) . '/', $content, $matches ) ) {
			foreach ( $matches[3] as $index => $raw ) {
				// [[shaped_gallery]] is an escaped shortcode, shown as text.
				if ( '[' === $matches[1][ $index ] && ']' === $matches[6][ $index ] ) {
					continue;
				}
				$atts = shortcode_parse_atts( $raw );
				$id   = is_array( $atts ) && is_numeric( $atts['id'] ?? null ) ? (int) $atts['id'] : 0;
				if ( $id > 0 ) {
					$ids[] = $id;
				}
			}
		}

		return array_values( array_unique( $ids ) );
	}

	/**
	 * Post types a saved album can be placed in and edited there: those edited with
	 * the block editor, and synced patterns — never this plugin's own, nor
	 * attachments. Site templates are left out: a theme's own template lives in a
	 * file until it is customized, and its title ("Single Posts") names no album.
	 *
	 * @return string[]
	 */
	public static function host_types(): array {
		$types = array();
		foreach ( get_post_types( array( 'show_ui' => true ), 'names' ) as $type ) {
			if ( PostType::POST_TYPE !== $type && 'attachment' !== $type && use_block_editor_for_post_type( $type ) ) {
				$types[] = (string) $type;
			}
		}
		$types[] = 'wp_block';

		return array_values( array_unique( $types ) );
	}

	/**
	 * The ids placed by gallery blocks in a block tree, at any depth.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @return int[]
	 */
	private static function placed( array $blocks ): array {
		$ids = array();
		foreach ( $blocks as $block ) {
			if ( BlockReference::BLOCK === ( $block['blockName'] ?? '' ) ) {
				$ref = BlockReference::ref_of( is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array() );
				if ( $ref > 0 ) {
					$ids[] = $ref;
				}
			}
			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$ids = array_merge( $ids, self::placed( $block['innerBlocks'] ) );
			}
		}

		return $ids;
	}
}
