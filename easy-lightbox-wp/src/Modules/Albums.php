<?php
/**
 * The Albums module: a site-wide switch, and nothing else to configure.
 *
 * @package ShapedPlugin\ShapedGallery
 */

namespace ShapedPlugin\ShapedGallery\Modules;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Owns no branch of `shaped_gallery_settings` — the same zero-settings shape as
 * {@see ReadyPatterns} and {@see ImageCustomUrl}. The Modules
 * grid's switch (`modules.albums`) IS the whole module; the dashboard card ships
 * `hasSettings: false` because there is no drawer to open.
 *
 * ## What the switch gates
 *
 * An album is a FEATURE of the one gallery block (a variation whose items come from
 * the `galleries` provider), not a block of its own, so there is no single place to
 * turn it off. Off reaches every surface an album has, and the render side is the
 * enforcement — every editor read is a courtesy that hides a control for a feature
 * that does not exist right now (§6.9's hide-don't-disable rule):
 *
 * - **Pages** — {@see \ShapedPlugin\ShapedGallery\Frontend\AlbumGate} answers
 *   `shaped_gallery_pre_render` for any album block, ahead of the placement and
 *   `?sg_album=` handlers: nothing for a visitor, a notice for someone who can
 *   edit — {@see \ShapedPlugin\ShapedGallery\Blocks\ProOnlyBlocks::refusal()}, the
 *   one refusal face (§26). Placements, shortcodes and page-builder embeds all reach the album's own
 *   block, so all of them are covered by that one gate.
 * - **REST** — `POST /albums`, `POST /albums/{id}/galleries` and the Ready Patterns
 *   album-demo routes refuse with 403; the dashboard listing leaves albums out.
 * - **Block editor** — the Album variation is not registered, and an album block
 *   already in content draws a placeholder instead of the album editors.
 * - **Dashboard** — no Albums tab, Add New Album, Create Album / Add to Album or
 *   album chips; the screen and its menu are called "Galleries".
 *
 * Nothing stored is touched. Every album post, placement and `sg_album` link is
 * exactly as it was, and all of it comes back the moment the module is on again.
 *
 * Pure static. No hooks.
 *
 * @since 1.2.5
 */
final class Albums {

	/**
	 * The module's key in {@see ModuleRegistry}.
	 *
	 * @var string
	 */
	public const KEY = 'albums';

	/**
	 * Whether the module is switched on in Settings → Modules.
	 *
	 * @return bool
	 */
	public static function is_enabled(): bool {
		return ModuleRegistry::is_enabled( self::KEY );
	}
}
