<?php
/**
 * An album's design, apart from its galleries.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes;

use ShapedPlugin\ShapedGallery\Core\GalleryMeta;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Cleans an album style and makes a new album in it.
 *
 * An album **style** is an album block's attributes with everything that names a
 * post taken out: what it looks like, never what it holds. The Ready Patterns
 * library's Album Demos hand one over ("Use style"), the editor inserts an empty
 * album in it, and Add Galleries saves the new album with it instead of the plain
 * {@see AlbumDefaults}.
 *
 * Kept out of AlbumDefaults on purpose: that class is mirrored token for token in the
 * free build, and the free build has no Album Demos to take a style from.
 *
 * Two rules, both here so the library and the REST route cannot disagree:
 *
 * - {@see self::clean()} keeps only the block's own attribute keys, minus the ones
 *   that point at posts or scope CSS. A style may come from another site (the demo
 *   site), so an unknown key is dropped rather than stored, and nothing in it can make
 *   the new album show galleries the user did not pick. Values are left to
 *   `GalleryOptions::normalize()`, which every render already runs — the same trust
 *   the editor gives a pattern's markup.
 * - {@see self::attributes()} lays the style over AlbumDefaults, so a key the style
 *   leaves out keeps the album default rather than the plain gallery default; and a
 *   style value equal to the gallery default is written only where AlbumDefaults
 *   says otherwise, so the stored block stays as compact as one made by hand.
 *
 * @since 1.1.0
 */
final class AlbumStyle {

	/**
	 * Attributes a style never carries.
	 *
	 * `items` are the galleries; `ref` and `galleryId` point at posts; `uniqueId` is
	 * the CSS scope each block mints for itself; `provider` is what makes the block an
	 * album, and is always set here.
	 *
	 * @var string[]
	 */
	const DROP = array( 'items', 'ref', 'galleryId', 'uniqueId', 'provider' );

	/**
	 * Keep the attribute keys a style may carry.
	 *
	 * @param mixed $raw Raw style, from a REST body or the provider.
	 * @return array<string,mixed> Clean style; empty when nothing usable came.
	 */
	public static function clean( $raw ): array {
		if ( ! is_array( $raw ) ) {
			return array();
		}

		$known = GalleryAttributesFactory::defaults();
		$clean = array();

		foreach ( $raw as $key => $value ) {
			if ( ! is_string( $key ) || ! array_key_exists( $key, $known ) || in_array( $key, self::DROP, true ) ) {
				continue;
			}
			// JSON can only give scalars, arrays and null; anything else is not an attribute.
			if ( ! is_scalar( $value ) && ! is_array( $value ) ) {
				continue;
			}
			$clean[ $key ] = $value;
		}

		return $clean;
	}

	/**
	 * A new album's attributes in a style (items excluded).
	 *
	 * @param mixed $style Raw style; cleaned here.
	 * @return array<string,mixed>
	 */
	public static function attributes( $style ): array {
		$attrs    = AlbumDefaults::attributes();
		$defaults = GalleryAttributesFactory::defaults();

		foreach ( self::clean( $style ) as $key => $value ) {
			if ( array_key_exists( $key, $attrs ) || $value !== $defaults[ $key ] ) {
				$attrs[ $key ] = $value;
			}
		}

		$attrs['provider'] = GalleryMeta::ALBUM_PROVIDER;

		return $attrs;
	}

	/**
	 * A new album's serialized block, in a style, holding these galleries.
	 *
	 * The styled twin of {@see AlbumDefaults::content()}. `$choices` carries the
	 * album's own title and description for each gallery, by position — what an
	 * Album Demo's album chose for its galleries, kept when the demo is inserted.
	 * Anything else in a choice is ignored: an entry's cover image is an attachment
	 * on the site that chose it.
	 *
	 * @param mixed                          $style       Raw style; cleaned here.
	 * @param int[]                          $gallery_ids Gallery post ids, in order.
	 * @param array<int,array<string,mixed>> $choices     Per-position `title` / `description`.
	 * @return string Block markup.
	 */
	public static function content( $style, array $gallery_ids, array $choices = array() ): string {
		$attrs             = self::attributes( $style );
		$attrs['uniqueId'] = BlockId::generate();
		$attrs['items']    = array();

		foreach ( array_values( $gallery_ids ) as $index => $gallery_id ) {
			$entry  = AlbumDefaults::entry( (int) $gallery_id );
			$choice = isset( $choices[ $index ] ) && is_array( $choices[ $index ] ) ? $choices[ $index ] : array();

			foreach ( array( 'title', 'description' ) as $key ) {
				if ( isset( $choice[ $key ] ) && is_string( $choice[ $key ] ) ) {
					$entry[ $key ] = $choice[ $key ];
				}
			}

			$attrs['items'][] = $entry;
		}

		return serialize_block(
			array(
				'blockName'    => AlbumDefaults::BLOCK,
				'attrs'        => $attrs,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}
}
