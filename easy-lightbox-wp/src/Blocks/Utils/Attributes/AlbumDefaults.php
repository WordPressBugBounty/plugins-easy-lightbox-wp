<?php
/**
 * What a new album starts as.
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
 * The starting attributes of an album block, and its serialized markup.
 *
 * An album is the ordinary gallery block with the `galleries` provider, so most of
 * its defaults are the gallery's. These are the few an album needs different: a
 * three-column grid with titles and photo counts on, because a cover without its
 * gallery's name is not an album, and Stacked covers on.
 *
 * The ONE place they are stated. The REST route that creates an album from the
 * dashboard serializes them here, and the block editor receives the same array (the
 * `albumDefaults` entry of the shared payload) for the Album variation — so an album
 * made from a page and one made from the dashboard start identical.
 *
 * ShapedGallery Pro's class, unchanged (§26): an album made in either build must start
 * the same, or a site that moves between them sees two kinds of new album. That
 * includes Stacked covers, a Pro feature here: a new album stores it on, this build
 * draws it flat ({@see ProFeatures::clamp()}) with the switch locked off, and once Pro
 * is active the album shows stacked like one made there.
 *
 * @since 1.2.4
 */
final class AlbumDefaults {

	/**
	 * Block name.
	 *
	 * @var string
	 */
	const BLOCK = 'shaped-gallery/gallery';

	/**
	 * The attributes a new album starts with (items excluded).
	 *
	 * Composite attributes are merged over the factory defaults rather than written
	 * partially, because the editor treats an object attribute as a whole: a partial
	 * `content` would drop every Style-tab key the panels read.
	 *
	 * @return array<string,mixed>
	 */
	public static function attributes(): array {
		$d = GalleryAttributesFactory::defaults();

		return array(
			'provider'      => GalleryMeta::ALBUM_PROVIDER,
			'layout'        => 'grid',
			'clickAction'   => 'url',
			'columns'       => array_merge(
				(array) $d['columns'],
				array(
					'desktop' => 3,
					'tablet'  => 2,
					'mobile'  => 1,
				)
			),
			'horizontalGap' => array_merge(
				(array) $d['horizontalGap'],
				array(
					'desktop' => 24,
					'tablet'  => 20,
					'mobile'  => 16,
				)
			),
			'verticalGap'   => array_merge(
				(array) $d['verticalGap'],
				array(
					'desktop' => 24,
					'tablet'  => 20,
					'mobile'  => 16,
				)
			),
			'content'       => array_merge(
				(array) $d['content'],
				array(
					'imageTitle'             => true,
					'imageTitleSource'       => 'title',
					'imageMeta'              => true,
					'imageDescription'       => false,
					'imageDescriptionSource' => 'description',
				)
			),
			// Stacked covers on: the deck is what tells a reader at a glance that a
			// cover opens a set of photos, not one. Set here rather than as the
			// `album` attribute's default, which every saved album that never
			// touched the toggle relies on — changing that would restyle them all.
			'album'         => array_merge(
				(array) $d['album'],
				array( 'stacked' => true )
			),
		);
	}

	/**
	 * One album entry: a gallery reference with the album's own (empty) choices.
	 *
	 * @param int $gallery_id Gallery post id.
	 * @return array<string,mixed>
	 */
	public static function entry( int $gallery_id ): array {
		return array(
			'id'          => $gallery_id,
			'title'       => '',
			'description' => '',
			'coverImage'  => 0,
		);
	}

	/**
	 * Add galleries to the end of an album's parsed blocks, in the order given.
	 *
	 * The PHP twin of the editor's `appendGalleries()` (album/entries.js), so the
	 * dashboard's Add to Album and the editor's Add Galleries append the same way: a
	 * gallery already in the album is not added twice, and the album's own choices for
	 * the galleries it already holds are kept as stored.
	 *
	 * @param array<int,array<string,mixed>> $blocks      Parsed blocks of the album post.
	 * @param int[]                          $gallery_ids Gallery post ids, in order.
	 * @return array{blocks: array<int,array<string,mixed>>, added: int[]}|null Null when
	 *         the blocks hold no album block.
	 */
	public static function append( array $blocks, array $gallery_ids ): ?array {
		foreach ( $blocks as $index => $block ) {
			$attrs = is_array( $block['attrs'] ?? null ) ? $block['attrs'] : array();
			if ( self::BLOCK !== ( $block['blockName'] ?? '' ) || GalleryMeta::ALBUM_PROVIDER !== ( $attrs['provider'] ?? '' ) ) {
				continue;
			}

			$items = is_array( $attrs['items'] ?? null ) ? array_values( $attrs['items'] ) : array();
			$held  = array_map( 'intval', array_column( $items, 'id' ) );
			$added = array();
			foreach ( $gallery_ids as $id ) {
				$id = (int) $id;
				if ( $id > 0 && ! in_array( $id, $held, true ) ) {
					$items[] = self::entry( $id );
					$held[]  = $id;
					$added[] = $id;
				}
			}

			$attrs['items']            = $items;
			$blocks[ $index ]['attrs'] = $attrs;

			return array(
				'blocks' => $blocks,
				'added'  => $added,
			);
		}

		return null;
	}

	/**
	 * The attributes of one new album holding `$gallery_ids`, in order.
	 *
	 * With its own `uniqueId` ({@see BlockId}), so the editor has nothing to write
	 * when the album is opened. Kept out of {@see self::attributes()}, which is shared
	 * by every album the editor creates and must not hand two blocks one id.
	 *
	 * @param int[] $gallery_ids Gallery post ids.
	 * @return array<string,mixed>
	 */
	public static function block_attributes( array $gallery_ids ): array {
		$attrs             = self::attributes();
		$attrs['uniqueId'] = BlockId::generate();
		$attrs['items']    = array_map( array( self::class, 'entry' ), array_values( $gallery_ids ) );

		return $attrs;
	}

	/**
	 * Serialized block markup for a new album holding `$gallery_ids`, in order.
	 *
	 * @param int[] $gallery_ids Gallery post ids.
	 * @return string
	 */
	public static function content( array $gallery_ids ): string {
		return serialize_block(
			array(
				'blockName'    => self::BLOCK,
				'attrs'        => self::block_attributes( $gallery_ids ),
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}
}
