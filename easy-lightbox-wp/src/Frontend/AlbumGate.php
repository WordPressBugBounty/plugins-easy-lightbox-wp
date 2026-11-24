<?php
/**
 * The Albums module's render-side gate.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Frontend;

use ShapedPlugin\ShapedGallery\Blocks\BlockReference;
use ShapedPlugin\ShapedGallery\Blocks\ProOnlyBlocks;
use ShapedPlugin\ShapedGallery\Core\GalleryMeta;
use ShapedPlugin\ShapedGallery\Modules\Albums;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Renders nothing in place of an album while the Albums module is off.
 *
 * Pro's class (`shaped-gallery-pro/src/Frontend/AlbumGate.php`), less its own
 * notice: this build has one refusal face, {@see ProOnlyBlocks::refusal()} (§26),
 * so the notice is that one's with {@see ProOnlyBlocks::MODULE_OFF}.
 *
 * ## One gate, every way an album reaches a page
 *
 * A placement (`{ "ref": <album> }`), the `[shaped_gallery]` shortcode and every
 * page-builder embed all end in {@see Frontend::render_shortcode()}, which renders
 * the album post's OWN gallery block — the one whose provider is `galleries`. That
 * inner block is the only thing that is unambiguously an album, so it is the only
 * thing this gate looks at: a placement of a plain gallery passes straight through,
 * and so does every inline gallery.
 *
 * **Priority 5, ahead of {@see AlbumView}.** `?sg_album=<album>/<gallery>` answers
 * the same filter at 10 by rendering one of the album's galleries in the album's
 * place. Off means there is no album to open a gallery from, so that link has to
 * lose to this gate rather than keep working as a back door.
 *
 * Nothing is rewritten. The album, its placements and its links are exactly as
 * stored and render again the moment the module is back on.
 *
 * @since 1.2.5
 */
final class AlbumGate {

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		// The block's own pre-render seam, not core's `pre_render_block`, so core's
		// block visibility still applies to whatever this returns.
		add_filter( 'shaped_gallery_pre_render', array( $this, 'refuse_album' ), 5, 2 );
	}

	/**
	 * `shaped_gallery_pre_render` — replace an album with nothing (or a notice)
	 * while the module is off.
	 *
	 * @param string|null         $pre_render Output an earlier handler chose, or null.
	 * @param array<string,mixed> $block      The parsed block (raw attributes).
	 * @return string|null Null to let the block render.
	 */
	public function refuse_album( $pre_render, array $block ): ?string {
		if ( null !== $pre_render ) {
			return $pre_render;
		}

		if ( Albums::is_enabled() || ! self::is_album_block( $block ) ) {
			return null;
		}

		return ProOnlyBlocks::refusal( ProOnlyBlocks::MODULE_OFF );
	}

	/**
	 * Whether a parsed block is an album's own block — the `galleries` provider,
	 * not a placement.
	 *
	 * A placement is left alone on purpose: it holds only `{ ref }` and renders the
	 * album post's block through the shortcode, which comes back through here.
	 * Deciding at the placement would mean loading the referenced post just to learn
	 * its kind, for every placement of every gallery on the page.
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @return bool
	 */
	public static function is_album_block( array $block ): bool {
		if ( BlockReference::BLOCK !== ( $block['blockName'] ?? '' ) || ! is_array( $block['attrs'] ?? null ) ) {
			return false;
		}

		return GalleryMeta::KIND_ALBUM === GalleryMeta::kind_of( $block['attrs'] )
			&& 0 === BlockReference::ref_of( $block['attrs'] );
	}
}
