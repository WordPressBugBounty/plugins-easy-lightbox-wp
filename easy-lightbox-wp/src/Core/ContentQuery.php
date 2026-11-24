<?php
/**
 * Finds posts by what their content holds.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Core;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * A content search `WP_Query` cannot express (its `s` splits the text into words and
 * searches the excerpt too).
 *
 * ShapedGallery Pro's class of the same name; this build carries the two methods it
 * needs — "which posts hold this attribute?" for the password gate
 * ({@see \ShapedPlugin\ShapedGallery\Frontend\GalleryPassword}) — and not Pro's
 * `ids()`, which serves page galleries, a Pro feature.
 *
 * @since 1.2.4
 */
final class ContentQuery {

	/**
	 * Ids of every post whose content matches `$pattern`, whatever its type or status.
	 *
	 * The question "who else holds this?" rather than "what can be listed": a post in
	 * the Trash or a draft still owns what it holds, so neither is left out. Only the
	 * rows that are not content of their own are skipped — revisions and autosaves
	 * (`revision`, `inherit`), which copy a post that is itself searched, and
	 * auto-drafts. Unindexed (no type or status list to narrow by), so it is for
	 * rare writes, never a render.
	 *
	 * @since 1.2.4
	 *
	 * @param string $pattern LIKE pattern, escaped ({@see contains()}).
	 * @return int[]
	 */
	public static function holding( string $pattern ): array {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching -- A write-time ownership check; it must see the table as it is.
		$ids = $wpdb->get_col(
			$wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts}
				WHERE post_type <> 'revision'
				AND post_status NOT IN ( 'auto-draft', 'inherit' )
				AND post_content LIKE %s",
				$pattern
			)
		);

		return array_map( 'intval', (array) $ids );
	}

	/**
	 * A LIKE pattern for "contains these texts, in this order".
	 *
	 * @since 1.2.4
	 *
	 * @param string ...$parts Literal texts.
	 * @return string
	 */
	public static function contains( string ...$parts ): string {
		global $wpdb;

		return '%' . implode( '%', array_map( array( $wpdb, 'esc_like' ), $parts ) ) . '%';
	}
}
