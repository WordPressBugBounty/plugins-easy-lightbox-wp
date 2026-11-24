<?php
/**
 * Abstract media provider contract.
 *
 * @package ShapedPlugin\ShapedGallery
 */

namespace ShapedPlugin\ShapedGallery\Providers;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Every media source (Media Library now; Dropbox / Google Photos / Instagram /
 * Dribbble later) extends this class. The layout compiler only ever sees the
 * normalized MediaItem[] returned by fetch(), so it never needs to know where
 * the bytes came from — adding a provider requires zero changes downstream.
 *
 * Normalized MediaItem shape (the universal currency consumed by every layout):
 * [
 *   'id'          => int|string,
 *   'type'        => 'image'|'video',
 *   'url'         => string,   // display source (thumbnail-sized for grids)
 *   'thumb'       => string,   // small thumbnail
 *   'full'        => string,   // full-size / lightbox source
 *   'width'       => int,
 *   'height'      => int,
 *   'alt'         => string,
 *   'title'       => string,
 *   'caption'     => string,
 *   'description' => string,
 *   'link'        => string,   // custom click-through URL (optional)
 *   'linkTarget'  => string,   // '_blank' to open `link` in a new tab (optional)
 *   'provider'    => string,   // provider id
 *   'srcset'      => string,   // optional: candidate list for `url` ("<url> <w>w, …")
 *   'sizes'       => string,   // optional: the provider's default `sizes` hint
 *   'meta'        => string,   // optional: a short secondary line (an album's "7 photos")
 *   'locked'      => bool,     // optional: the content behind the tile needs a password (a lock badge)
 * ]
 *
 * `srcset`/`sizes` are OPT-IN (see the `srcset` fetch arg below) because they are
 * long strings: the media-manager browse payload — which the editor persists into
 * the block's `items` attribute — must not carry them.
 */
abstract class Abstract_Media_Provider {

	/**
	 * Unique provider id, e.g. 'media_library', 'dropbox'.
	 *
	 * @return string
	 */
	abstract public function get_id(): string;

	/**
	 * Human-readable label shown in the Connect & Import rail.
	 *
	 * @return string
	 */
	abstract public function get_label(): string;

	/**
	 * Inline SVG glyph for the provider (mirrors the prototype `brands[].glyph`).
	 *
	 * @return string
	 */
	abstract public function get_icon(): string;

	/**
	 * Whether this provider is usable right now. MVP: only Media Library is true.
	 *
	 * @return bool
	 */
	abstract public function is_available(): bool;

	/**
	 * Whether this provider is a Pro/add-on feature (renders as a locked teaser).
	 *
	 * @return bool
	 */
	abstract public function is_pro(): bool;

	/**
	 * Optional short description for the connect panel.
	 *
	 * @return string
	 */
	public function get_description(): string {
		return '';
	}

	/**
	 * Fetch media and return a normalized MediaItem[].
	 *
	 * Implementations MUST return the shape documented in the class doc-block.
	 *
	 * Recognized args are provider-specific, but three are conventional:
	 *
	 * - `ids` — the render path's fast path.
	 * - `size` — the display size the caller wants `url` to point at (the block's
	 *   Image Resolution setting). A provider that exposes only one URL per item
	 *   ignores it; one that has variants SHOULD resolve `url` (and its
	 *   `width`/`height`) at that size, leaving `thumb` and `full` alone. Resolving
	 *   it here keeps size knowledge with the media source instead of in the
	 *   renderer, and costs no extra request.
	 * - `srcset` (bool) — also return the `srcset`/`sizes` candidate strings for
	 *   `url`. Opt-in so the browse payload the editor persists stays lean; the
	 *   render path asks for it, the media manager does not.
	 *
	 * The render path also passes two read-only facts most providers ignore:
	 *
	 * - `owner` (int) — the saved `shaped_gallery` post being rendered, 0 for a block
	 *   built in place on a page.
	 * - `items` — the block's stored items, so a provider can read per-item hints
	 *   it stores there (the galleries provider's own cover images).
	 *
	 * @param array $args Query args (ids, size, srcset, owner, items, search, page, per_page, …).
	 * @return array<int,array<string,mixed>>
	 */
	abstract public function fetch( array $args ): array;

	/**
	 * The layouts this provider's items can be drawn in. Empty means every layout.
	 *
	 * Read by `GalleryOptions::normalize()`, which moves a stored layout outside the
	 * list onto its first entry — a rule declared by the source of the items rather
	 * than a branch on the provider id in the normalizer.
	 *
	 * @since 1.2.4
	 *
	 * @return string[]
	 */
	public function layouts(): array {
		return array();
	}

	/**
	 * Option values a gallery of this provider's items is held to, whatever it
	 * stores, as a partial attribute map merged over the normalized attributes.
	 *
	 * @since 1.2.4
	 *
	 * @return array<string,mixed>
	 */
	public function locked_options(): array {
		return array();
	}

	/**
	 * Whether a stored item the fetch did not resolve still renders from its stored
	 * copy.
	 *
	 * True for media: an external URL, or an attachment the library cannot answer for
	 * right now, is still a picture worth drawing. False for a source whose items are
	 * references to records that can be deleted, where the stored copy would bring a
	 * deleted record back.
	 *
	 * @since 1.2.4
	 *
	 * @return bool
	 */
	public function keeps_unresolved(): bool {
		return true;
	}

	/**
	 * Whether every item this provider returns carries its own click-through link.
	 *
	 * Such a link is the item's purpose rather than an optional extra, so it is
	 * followed whether or not the Image Custom URL module is on
	 * ({@see \ShapedPlugin\ShapedGallery\Blocks\Utils\Attributes\GalleryOptions::custom_url_active()}).
	 *
	 * @since 1.2.4
	 *
	 * @return bool
	 */
	public function owns_links(): bool {
		return false;
	}

	/**
	 * Serialize the provider's public metadata for the REST catalog / React rail.
	 *
	 * @return array<string,mixed>
	 */
	public function to_array(): array {
		return array(
			'id'          => $this->get_id(),
			'label'       => $this->get_label(),
			'icon'        => $this->get_icon(),
			'description' => $this->get_description(),
			'available'   => $this->is_available(),
			'pro'         => $this->is_pro(),
		);
	}
}
