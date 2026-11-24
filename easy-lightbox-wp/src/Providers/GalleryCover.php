<?php
/**
 * A saved gallery's cover image.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Providers;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Resolves the image that stands for a saved gallery: an image of the album's own
 * (uploaded for it), else the gallery's first item in its stored order.
 *
 * The image is fetched through the gallery's OWN provider — the same call the
 * gallery's render makes — so a cover is as fresh as the gallery itself (a replaced
 * file, a regenerated size) and works for any provider, not just the Media Library.
 * Nothing about the image is stored on the album. When the provider cannot answer,
 * the gallery's own stored copy of that item is used, exactly as the gallery's render
 * would fall back.
 *
 * An album's own image is a Media Library attachment that need not be in the
 * gallery, so it is fetched through the Media Library provider. An attachment that
 * is gone, or is not an image, falls back to the gallery's own cover rather than
 * leaving the album with a blank card.
 *
 * Batched: one fetch per provider for all the galleries asked about at once, so an
 * album of twenty Media Library galleries costs one provider call, not twenty — its
 * own images included.
 *
 * Shared by the album render ({@see GalleriesProvider}) and the REST rows the editor
 * and the dashboard draw cover cards from, so a cover looks the same everywhere.
 *
 * Watermarking is ShapedGallery Pro's: its copy of this class marks each cover with
 * its gallery's settings. This build has no watermark, so a cover is the picture as
 * the gallery itself shows it.
 *
 * An album's own image ({@see self::image_id()}) is honoured here as in Pro; the
 * capability map turns it off before this is reached (`albumCoverImage`, §26), so a
 * Free album's cover is each gallery's first photo.
 *
 * @since 1.2.4
 */
final class GalleryCover {

	/**
	 * Media fields a cover carries over from the item it was resolved from.
	 *
	 * @var string[]
	 */
	const FIELDS = array( 'url', 'thumb', 'full', 'width', 'height', 'srcset', 'sizes' );

	/**
	 * The provider an album's own cover image is fetched through.
	 *
	 * @var string
	 */
	const LIBRARY = 'media_library';

	/**
	 * Resolve covers for several galleries at once.
	 *
	 * @param array<int|string,array{attrs:array<string,mixed>,image?:mixed}> $galleries Caller's key (a gallery post id, usually) =>
	 *                                                                         the gallery's raw block attributes and the album's own
	 *                                                                         image (attachment id, 0 = none).
	 * @param string                                                          $size      Display size (Image Resolution).
	 * @param bool                                                            $srcset    Whether to ask for srcset candidates.
	 * @return array<int|string,array<string,mixed>> Same keys => cover media fields plus `item` (the id of the item
	 *                                               used; '' for the album's own image). Absent for a gallery with no
	 *                                               items and no image of the album's own.
	 */
	public static function resolve( array $galleries, string $size, bool $srcset = false ): array {
		$picks  = array();
		$wanted = array();

		foreach ( $galleries as $gallery_id => $gallery ) {
			$attrs = is_array( $gallery['attrs'] ?? null ) ? $gallery['attrs'] : array();
			$pick  = self::first_item( $attrs );
			$image = self::image_id( $gallery['image'] ?? 0 );
			if ( null === $pick && 0 === $image ) {
				continue;
			}

			$provider             = self::provider_id( $attrs );
			$picks[ $gallery_id ] = array(
				'provider' => $provider,
				'item'     => $pick,
				'image'    => $image,
			);

			if ( ! empty( $pick['id'] ) && is_numeric( $pick['id'] ) ) {
				$wanted[ $provider ][] = (int) $pick['id'];
			}
			if ( $image > 0 ) {
				$wanted[ self::LIBRARY ][] = $image;
			}
		}

		$fresh = self::fetch( $wanted, $size, $srcset );

		$covers = array();
		foreach ( $picks as $gallery_id => $pick ) {
			$own = $pick['image'] > 0 ? ( $fresh[ self::LIBRARY ][ $pick['image'] ] ?? null ) : null;
			if ( is_array( $own ) && 'image' === ( $own['type'] ?? '' ) ) {
				$covers[ $gallery_id ] = self::still( $own ) + array( 'item' => '' );
				continue;
			}
			if ( null === $pick['item'] ) {
				continue;
			}

			$stored = $pick['item'];
			$id     = $stored['id'] ?? '';
			$source = ( is_numeric( $id ) && isset( $fresh[ $pick['provider'] ][ (int) $id ] ) )
				? $fresh[ $pick['provider'] ][ (int) $id ]
				: $stored;

			$covers[ $gallery_id ] = self::still( $source ) + array( 'item' => $id );
		}

		return $covers;
	}

	/**
	 * The item a gallery's cover is drawn from: its first, in its stored order.
	 *
	 * @param array<string,mixed> $attrs Raw gallery block attributes.
	 * @return array<string,mixed>|null Null for an empty gallery.
	 */
	public static function first_item( array $attrs ): ?array {
		$items = array_values(
			array_filter(
				is_array( $attrs['items'] ?? null ) ? $attrs['items'] : array(),
				'is_array'
			)
		);

		return $items[0] ?? null;
	}

	/**
	 * An album's own cover image id: a positive attachment id, else 0.
	 *
	 * Cast, never absint(): a stored -3 is no attachment, not attachment 3.
	 *
	 * @param mixed $raw Stored value.
	 * @return int
	 */
	public static function image_id( $raw ): int {
		$id = is_numeric( $raw ) ? (int) $raw : 0;

		return $id > 0 ? $id : 0;
	}

	/**
	 * The provider id a gallery's items come from.
	 *
	 * @param array<string,mixed> $attrs Raw gallery block attributes.
	 * @return string
	 */
	private static function provider_id( array $attrs ): string {
		$provider = isset( $attrs['provider'] ) ? sanitize_key( (string) $attrs['provider'] ) : '';

		return '' !== $provider ? $provider : 'media_library';
	}

	/**
	 * One fetch per provider, indexed by item id.
	 *
	 * A provider whose items are themselves links to galleries is never asked: a
	 * cover is a picture, and asking it would let an album resolve albums.
	 *
	 * @param array<string,int[]> $wanted Provider id => item ids.
	 * @param string              $size   Display size.
	 * @param bool                $srcset Whether to ask for srcset candidates.
	 * @return array<string,array<int,array<string,mixed>>>
	 */
	private static function fetch( array $wanted, string $size, bool $srcset ): array {
		$fresh = array();

		foreach ( $wanted as $provider_id => $ids ) {
			$provider = Provider_Registry::get( $provider_id );
			if ( ! $provider || ! $provider->is_available() || $provider->owns_links() ) {
				continue;
			}

			$rows = $provider->fetch(
				array(
					'ids'    => array_values( array_unique( $ids ) ),
					'size'   => $size,
					'srcset' => $srcset,
				)
			);

			foreach ( $rows as $row ) {
				if ( isset( $row['id'] ) && is_numeric( $row['id'] ) ) {
					$fresh[ $provider_id ][ (int) $row['id'] ] = $row;
				}
			}
		}

		return $fresh;
	}

	/**
	 * The still image of an item, as cover media fields.
	 *
	 * A cover is always a picture: a video contributes its poster (or its thumbnail),
	 * never the file, so an album tile is never a player.
	 *
	 * @param array<string,mixed> $item MediaItem.
	 * @return array<string,mixed>
	 */
	private static function still( array $item ): array {
		$cover = array();
		foreach ( self::FIELDS as $field ) {
			if ( isset( $item[ $field ] ) && is_scalar( $item[ $field ] ) ) {
				$cover[ $field ] = $item[ $field ];
			}
		}

		if ( 'video' === ( $item['type'] ?? '' ) ) {
			$still          = (string) ( $item['poster'] ?? '' );
			$still          = '' !== $still ? $still : (string) ( $item['thumb'] ?? '' );
			$cover['url']   = $still;
			$cover['thumb'] = $still;
			$cover['full']  = $still;
			unset( $cover['srcset'], $cover['sizes'] );
		}

		return $cover;
	}
}
