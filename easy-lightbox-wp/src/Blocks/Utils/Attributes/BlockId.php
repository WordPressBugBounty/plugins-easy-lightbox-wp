<?php
/**
 * A gallery block's `uniqueId`, made on the server.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Makes the `uniqueId` a gallery block is seeded with.
 *
 * The editor gives a block without one an id as it mounts (`useUniqueId`), and that
 * write is an edit: a new post the user has not touched becomes "changed", and
 * autosave turns its hidden auto-draft into a listed, empty draft. Seeding the id on
 * the server — wherever the server writes the block's first markup — leaves the
 * editor nothing to write, so opening a new album or gallery and leaving saves
 * nothing.
 *
 * Same shape as the editor's (`sp-shaped-gallery-<random>-<6 chars>`), so the two
 * are interchangeable and the renderer, the CSS scope and the password verifier
 * treat them alike.
 *
 * ShapedGallery Pro's class (§26): {@see renew()} is Pro's method token for token,
 * because both builds' Duplicate must give a copy its own ids in the same way.
 *
 * @since 1.2.4
 */
final class BlockId {

	/**
	 * Prefix every gallery block id carries.
	 *
	 * @var string
	 */
	const PREFIX = 'sp-shaped-gallery-';

	/**
	 * A fresh id. Never put one in shared defaults: every block needs its own.
	 *
	 * @return string
	 */
	public static function generate(): string {
		$random = bin2hex( random_bytes( 7 ) );

		return self::PREFIX . substr( $random, 0, 8 ) . '-' . substr( $random, 8, 6 );
	}

	/**
	 * Stored content with every gallery block given a fresh id — for a copy, which
	 * must not share its original's scoped stylesheet or password verifier.
	 *
	 * Only the id's own text changes, inside each gallery block's comment, so the
	 * rest of the content is byte for byte what it was: no parse-and-serialize round
	 * trip to turn an empty `{}` into `[]` or drop a block it can't read. An id is
	 * class-sanitized wherever it is read, so it is always plain in the JSON.
	 *
	 * @param string $content Block markup.
	 * @return array{content:string,ids:array<string,string>} The new content, and old id => new id.
	 */
	public static function renew( string $content ): array {
		$ids = array();

		$renewed = preg_replace_callback(
			'#<!--\s+wp:shaped-gallery/gallery\s+(\{.*?\})\s+(/)?-->#s',
			static function ( array $block ) use ( &$ids ): string {
				return (string) preg_replace_callback(
					'#"uniqueId":"([A-Za-z0-9_-]+)"#',
					static function ( array $attr ) use ( &$ids ): string {
						$ids[ $attr[1] ] = $ids[ $attr[1] ] ?? self::generate();

						return '"uniqueId":"' . $ids[ $attr[1] ] . '"';
					},
					$block[0]
				);
			},
			$content
		);

		return array(
			'content' => is_string( $renewed ) ? $renewed : $content,
			'ids'     => $ids,
		);
	}
}
