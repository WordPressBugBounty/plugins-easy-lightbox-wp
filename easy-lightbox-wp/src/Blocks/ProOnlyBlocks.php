<?php
/**
 * ShapedGallery Pro content this build refuses to draw.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Blocks;

use ShapedPlugin\ShapedGallery\Core\ProFeatures;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * What stands in the place of an album this build must not show.
 *
 * Albums render in this build (§26), and a Pro-only value on one is drawn as its free
 * fallback ({@see ProFeatures::clamp()}) — a Metro album as Grid, a custom cover as
 * the gallery's first photo. A few values have no honest fallback, because the free
 * neighbour would publish what the author locked: a password-protected album is not
 * a public album with its password removed. Those are REFUSED, and this class is what
 * a refusal looks like:
 *
 * - for a visitor, nothing — a public page must not advertise a missing plugin, and
 *   must not show the album;
 * - for anyone who can edit the site, a plain notice naming what keeps the album off
 *   the page and how to put it back, so a site that switched Pro off is TOLD why an
 *   album went quiet rather than left to guess.
 *
 * Two refusals reach it:
 *
 * 1. What the capability map denies on the block itself — the album's Advanced →
 *    Visibility set to Password ({@see ProFeatures::denied_by()}), answered by the one
 *    visibility gate ({@see \ShapedPlugin\ShapedGallery\Frontend\GalleryVisibility::DENIED})
 *    so the block, an album's open view and the Ajax window all refuse together.
 * 2. A WordPress post password (Status → Password protected) on a saved ALBUM, which
 *    the shortcode refuses before anything renders ({@see self::POST_PASSWORD}). Pro
 *    shows core's password form there; this build has no password-protected albums,
 *    so it fails closed instead. A saved GALLERY's post password is honoured with
 *    core's form, as in Pro — that is a WordPress feature, not a Pro one.
 *
 * The block's data is never touched. Its attributes are declared in
 * `GalleryAttributesFactory` precisely so the editor keeps them, and with Pro active
 * the album shows exactly as it was.
 *
 * Until 1.2.4 this class answered `shaped_gallery_pre_render` for every album and
 * album placement; placements now render through {@see BlockReference} and albums
 * through the ordinary renderer, so it hooks nothing.
 *
 * @since 1.2.4
 */
final class ProOnlyBlocks {

	/**
	 * Block name.
	 *
	 * @var string
	 */
	const BLOCK = 'shaped-gallery/gallery';

	/**
	 * Refusal reason: a saved album behind a WordPress post password. Not a map
	 * feature of its own — it is `albumPasswordVisibility`'s second door — but it
	 * needs its own sentence, because the fix is in a different panel.
	 *
	 * @var string
	 */
	const POST_PASSWORD = 'albumPostPassword';

	/**
	 * Refusal reason: the Albums module is switched off
	 * ({@see \ShapedPlugin\ShapedGallery\Modules\Albums},
	 * {@see \ShapedPlugin\ShapedGallery\Frontend\AlbumGate}). Not a Pro lock — the
	 * site chose it — so it says where to turn albums back on instead of selling Pro.
	 *
	 * @var string
	 */
	const MODULE_OFF = 'albumsModuleOff';

	/**
	 * Whether a parsed block is content this build refuses: a gallery block holding a
	 * value the capability map denies.
	 *
	 * @param array<string,mixed> $block Parsed block.
	 * @return bool
	 */
	public static function is_pro_only( array $block ): bool {
		if ( self::BLOCK !== ( $block['blockName'] ?? '' ) || ! is_array( $block['attrs'] ?? null ) ) {
			return false;
		}

		return '' !== ProFeatures::denied_by( $block['attrs'] );
	}

	/**
	 * What renders in a refused album's place: the notice for someone who can edit
	 * the site, nothing for anyone else.
	 *
	 * @param string $reason A map feature id ({@see ProFeatures::denied_by()}) or
	 *                       {@see self::POST_PASSWORD}.
	 * @return string
	 */
	public static function refusal( string $reason ): string {
		if ( ! current_user_can( 'edit_posts' ) ) {
			return '';
		}

		// The notice replaces the gallery, so the gallery's own enqueue never runs —
		// but the notice still needs the stylesheet that draws it.
		if ( ! is_admin() ) {
			wp_enqueue_style( 'shaped-gallery-style' );
		}

		return self::notice( $reason );
	}

	/**
	 * The notice itself.
	 *
	 * @param string $reason Refusal reason.
	 * @return string
	 */
	public static function notice( string $reason ): string {
		switch ( $reason ) {
			case 'albumPasswordVisibility':
				$title = __( 'This album is password protected', 'easy-lightbox-wp' );
				$text  = __( 'Password-protected albums are a ShapedGallery Pro feature, so visitors see nothing in its place. Set the album’s Visibility to Public or Private, or activate ShapedGallery Pro. Only people who can edit this site see this message.', 'easy-lightbox-wp' );
				break;
			case self::MODULE_OFF:
				$title = __( 'Albums are switched off', 'easy-lightbox-wp' );
				$text  = __( 'This album is hidden because the Albums module is off, so visitors see nothing in its place. Turn it back on in ShapedGallery → Settings → Modules. Only people who can edit this site see this message.', 'easy-lightbox-wp' );
				break;
			case self::POST_PASSWORD:
				$title = __( 'This album is password protected', 'easy-lightbox-wp' );
				$text  = __( 'This album has a WordPress post password, and password-protected albums are a ShapedGallery Pro feature, so visitors see nothing in its place. Remove the password, or activate ShapedGallery Pro. Only people who can edit this site see this message.', 'easy-lightbox-wp' );
				break;
			default:
				$title = __( 'This album needs ShapedGallery Pro', 'easy-lightbox-wp' );
				$text  = __( 'It uses a ShapedGallery Pro feature this version cannot show, so visitors see nothing in its place. Only people who can edit this site see this message.', 'easy-lightbox-wp' );
		}

		return sprintf(
			'<div class="shaped-gallery-pro-only" role="note"><p class="shaped-gallery-pro-only__title">%1$s</p><p class="shaped-gallery-pro-only__text">%2$s</p></div>',
			esc_html( $title ),
			esc_html( $text )
		);
	}
}
