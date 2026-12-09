<?php
/**
 * Ready Patterns: the page an Album Demo's album sits in, brought along on Insert.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Patterns;

use ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\AlbumDefaults;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;

if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * An Album Demo's section — its heading, text and layout around the album.
 *
 * Pro's class (its `docs/architecture/ready-patterns.md` holds the design), plus
 * {@see self::blocks()}, which hands what a section would insert to this build's
 * lock. The library's preview shows the whole demo page, so Insert brings the whole
 * of it: the serving site sends the page's blocks with the album's own block
 * replaced by a slot (a gallery block holding only {@see self::SLOT_ATTR}), and once
 * {@see AlbumImport} has rebuilt the album here, the slot becomes a placement of it.
 * A bundle with no section (an older serving site, or a demo whose album is a
 * shortcode) inserts the album alone, as before.
 *
 * The markup is untrusted, so it is hardened here as a bundle's galleries are
 * ({@see PatternLibrary::album_bundle()}), not taken as sent. Every block that could
 * name a post on this site goes: a placement (`ref`) or album other than the slot,
 * a synced pattern (`core/block`), and a `[shaped_gallery]` shortcode in any block's
 * HTML — an id from the serving site is somebody else's post here. So do the
 * Custom HTML and Shortcode blocks: raw code an inserted section has no business
 * bringing. A gallery holding its own photos stays, without the keys that are a
 * site's own (`galleryId`, `uniqueId`) and without Visibility, as a bundle's
 * galleries travel. Exactly one slot is kept; a section without one is no section.
 *
 * What is left then goes through core's own kses — `filter_block_content()` and
 * `wp_kses_post()`, what a save gets from an author without `unfiltered_html` — so
 * no script, event handler or frame arrives in any block's HTML or attributes,
 * Classic and unknown blocks included. Without it the section would reach the page
 * as sent: Insert is for administrators, and an administrator's save skips that
 * filter.
 *
 * **A deliberate exception to §13**, which forbids kses over serialized block
 * content because it rewrites attribute values. It does here too, and only where
 * core's save would: a string attribute's `&` is stored as `&amp;` and its tags are
 * filtered, while layouts, numbers, switches and the responsive maps come through
 * exactly (`verify-album-section.php` §H). That is what every author without
 * `unfiltered_html` already stores for the same block, and the gallery renderer
 * escapes at output either way. §13's rule guards this plugin's own content on its
 * way to a save; this is a third site's, and as sent it would carry a script into
 * an administrator's page.
 *
 * **Hardening is not the lock.** Whether this build may insert what is left is
 * {@see PatternLibrary}'s call, made on {@see self::blocks()}: a section is judged
 * as the demo's album and galleries are, and one block the lock refuses refuses the
 * whole demo.
 *
 * Pure apart from core's block parser, serializer and kses.
 *
 * @since 1.2.5
 */
final class AlbumSection {

	/**
	 * The attribute marking the album's place in a section (the serving site's
	 * `SP_Shaped_Pattern_Album_Showcase::SLOT_ATTR`).
	 *
	 * @var string
	 */
	public const SLOT_ATTR = 'albumSlot';

	/**
	 * Blocks a section never brings: raw code, and a synced pattern's reference.
	 *
	 * @var string[]
	 */
	private const DROPPED = array( 'core/html', 'core/shortcode', 'core/block' );

	/**
	 * Untrusted section markup, hardened: one slot, nothing that names a post.
	 *
	 * @param mixed $markup Section from the serving site.
	 * @return string Markup, or '' when there is no usable section.
	 */
	public static function harden( $markup ): string {
		if ( ! is_string( $markup ) || '' === trim( $markup ) ) {
			return '';
		}

		$slots  = 0;
		$blocks = self::clean( parse_blocks( $markup ), $slots );
		if ( 0 === $slots ) {
			return '';
		}

		// Both halves of core's kses for such an author: the blocks' attributes, then
		// the HTML around them. Called directly, not left to the `pre_kses` filter
		// that joins them on save, so neither depends on a filter a site may remove.
		return wp_kses_post( filter_block_content( serialize_blocks( $blocks ), 'post' ) );
	}

	/**
	 * Every block a hardened section would insert besides its slot, at any depth.
	 *
	 * What this build's lock judges ({@see PatternLibrary::album_bundle()}): read
	 * from the hardened markup, so it is exactly what Insert would place — nothing
	 * {@see self::harden()} removed is judged, and nothing it kept is missed. A
	 * Classic chunk (no block name) is HTML, already through kses, and not listed.
	 *
	 * @param string $section Section from {@see self::harden()}.
	 * @return array<int,array{name:string,attrs:array<string,mixed>}> In document order.
	 */
	public static function blocks( string $section ): array {
		if ( '' === $section ) {
			return array();
		}

		$out = array();
		self::collect( parse_blocks( $section ), $out );

		return $out;
	}

	/**
	 * A hardened section with its slot turned into a placement of an album.
	 *
	 * @param string $section  Section from {@see self::harden()}.
	 * @param int    $album_id The album rebuilt here.
	 * @return string Markup, or '' when there is no slot to fill.
	 */
	public static function place( string $section, int $album_id ): string {
		if ( '' === $section || $album_id <= 0 ) {
			return '';
		}

		$placed = false;
		$blocks = self::fill( parse_blocks( $section ), $album_id, $placed );

		return $placed ? serialize_blocks( $blocks ) : '';
	}

	/**
	 * A block list with everything a section may not bring removed.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param int                            $slots  Slots kept so far.
	 * @return array<int,array<string,mixed>>
	 */
	private static function clean( array $blocks, int &$slots ): array {
		$out = array();

		foreach ( $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}

			$name = isset( $block['blockName'] ) ? (string) $block['blockName'] : '';

			if ( AlbumDefaults::BLOCK === $name ) {
				$gallery = self::gallery( $block, $slots );
				if ( null !== $gallery ) {
					$out[] = $gallery;
				}
				continue;
			}

			if ( in_array( $name, self::DROPPED, true ) ) {
				continue;
			}

			$block = self::without_shortcodes( $block );
			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$block = self::with_inner( $block, $slots );
			}

			$out[] = $block;
		}

		return $out;
	}

	/**
	 * One gallery block as a section may carry it, or null to drop it.
	 *
	 * @param array<string,mixed> $block Parsed gallery block.
	 * @param int                 $slots Slots kept so far.
	 * @return array<string,mixed>|null
	 */
	private static function gallery( array $block, int &$slots ): ?array {
		$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();

		if ( array_key_exists( self::SLOT_ATTR, $attrs ) ) {
			if ( true !== $attrs[ self::SLOT_ATTR ] || $slots > 0 ) {
				return null;
			}
			++$slots;
			return self::block( array( self::SLOT_ATTR => true ) );
		}

		// An album or a placement names posts on the serving site.
		if ( GalleryMeta::ALBUM_PROVIDER === ( $attrs['provider'] ?? '' ) || ! empty( $attrs['ref'] ) ) {
			return null;
		}

		unset( $attrs['ref'], $attrs['galleryId'], $attrs['uniqueId'] );
		if ( isset( $attrs['advanced'] ) && is_array( $attrs['advanced'] ) ) {
			unset( $attrs['advanced']['visibility'] );
		}

		return self::block( $attrs );
	}

	/**
	 * Gather every named block but the slot, depth first, in document order.
	 *
	 * @param array<int,array<string,mixed>>                          $blocks Parsed blocks.
	 * @param array<int,array{name:string,attrs:array<string,mixed>}> $out    Gathered so far.
	 * @return void
	 */
	private static function collect( array $blocks, array &$out ): void {
		foreach ( $blocks as $block ) {
			if ( ! is_array( $block ) ) {
				continue;
			}

			$name  = isset( $block['blockName'] ) ? (string) $block['blockName'] : '';
			$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();

			if ( '' !== $name && ! ( AlbumDefaults::BLOCK === $name && true === ( $attrs[ self::SLOT_ATTR ] ?? null ) ) ) {
				$out[] = array(
					'name'  => $name,
					'attrs' => $attrs,
				);
			}

			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				self::collect( $block['innerBlocks'], $out );
			}
		}
	}

	/**
	 * The slot, wherever it is, as a placement of the album.
	 *
	 * @param array<int,array<string,mixed>> $blocks   Parsed blocks.
	 * @param int                            $album_id Album id.
	 * @param bool                           $placed   Whether the slot was filled.
	 * @return array<int,array<string,mixed>>
	 */
	private static function fill( array $blocks, int $album_id, bool &$placed ): array {
		foreach ( $blocks as $index => $block ) {
			if ( $placed ) {
				break;
			}

			$attrs = isset( $block['attrs'] ) && is_array( $block['attrs'] ) ? $block['attrs'] : array();
			if ( AlbumDefaults::BLOCK === ( $block['blockName'] ?? '' ) && true === ( $attrs[ self::SLOT_ATTR ] ?? null ) ) {
				$blocks[ $index ] = self::block( array( 'ref' => $album_id ) );
				$placed           = true;
				break;
			}

			if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
				$blocks[ $index ]['innerBlocks'] = self::fill( $block['innerBlocks'], $album_id, $placed );
			}
		}

		return $blocks;
	}

	/**
	 * A block whose inner blocks went through clean(), its `innerContent`
	 * placeholders kept in step: `serialize_block()` writes the n-th inner block
	 * at the n-th `null`, so a dropped inner block takes its own `null` with it.
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @param int                 $slots Slots kept so far.
	 * @return array<string,mixed>
	 */
	private static function with_inner( array $block, int &$slots ): array {
		$inner = array();
		$kept  = array();
		foreach ( $block['innerBlocks'] as $child ) {
			$next   = self::clean( array( $child ), $slots );
			$kept[] = ! empty( $next );
			if ( $next ) {
				$inner[] = $next[0];
			}
		}

		$content = array();
		$n       = 0;
		foreach ( isset( $block['innerContent'] ) && is_array( $block['innerContent'] ) ? $block['innerContent'] : array() as $chunk ) {
			if ( null !== $chunk ) {
				$content[] = $chunk;
				continue;
			}
			if ( ! empty( $kept[ $n ] ) ) {
				$content[] = null;
			}
			++$n;
		}

		$block['innerBlocks']  = $inner;
		$block['innerContent'] = $content;

		return $block;
	}

	/**
	 * A block with every `[shaped_gallery]` shortcode cut from its HTML.
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @return array<string,mixed>
	 */
	private static function without_shortcodes( array $block ): array {
		$pattern = '/\[shaped_gallery\b[^\]]*\]/';

		if ( isset( $block['innerHTML'] ) && is_string( $block['innerHTML'] ) ) {
			$block['innerHTML'] = (string) preg_replace( $pattern, '', $block['innerHTML'] );
		}
		if ( isset( $block['innerContent'] ) && is_array( $block['innerContent'] ) ) {
			foreach ( $block['innerContent'] as $index => $chunk ) {
				if ( is_string( $chunk ) ) {
					$block['innerContent'][ $index ] = (string) preg_replace( $pattern, '', $chunk );
				}
			}
		}

		return $block;
	}

	/**
	 * An attribute-only gallery block.
	 *
	 * @param array<string,mixed> $attrs Attributes.
	 * @return array<string,mixed> Parsed block.
	 */
	private static function block( array $attrs ): array {
		return array(
			'blockName'    => AlbumDefaults::BLOCK,
			'attrs'        => $attrs,
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		);
	}
}
