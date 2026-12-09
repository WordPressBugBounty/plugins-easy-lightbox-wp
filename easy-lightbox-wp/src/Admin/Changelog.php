<?php
/**
 * The plugin changelog, as WordPress.org publishes it.
 *
 * @package ShapedPlugin\ShapedGallery
 */

declare(strict_types=1);

namespace ShapedPlugin\ShapedGallery\Admin;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Reads the changelog the dashboard's version pill opens.
 *
 * WordPress.org already holds it: the `== Changelog ==` section of each release's
 * readme.txt is what the plugins API serves as HTML — the same source core's own
 * "View version details" reads. So there is one copy to keep up to date, and it
 * covers the release an update is offering, not only the installed one. Pro reads
 * its own from its store (`License\Changelog`); the two are separate products.
 *
 * - Read only when the drawer opens (`Rest\ChangelogController`), never on a page
 *   load, and nothing about the site is sent: the request names the plugin only.
 * - Cached for a day: the changelog changes once a release.
 * - A failed read is cached too, for a short while, so an unreachable API is not
 *   asked again on every open; the drawer links to the plugin's page instead.
 * - Sanitized with `wp_kses_post()` on the way in, because the drawer prints it
 *   as HTML.
 *
 * @since 1.2.5
 */
final class Changelog {

	/**
	 * Transient holding the last read.
	 *
	 * Un-infixed: Pro's is `shaped_gallery_pro_changelog`, from another source.
	 *
	 * @var string
	 */
	const TRANSIENT = 'shaped_gallery_changelog';

	/**
	 * The plugins API, asked for this plugin only.
	 *
	 * @var string
	 */
	const ENDPOINT = 'https://api.wordpress.org/plugins/info/1.2/?action=plugin_information&request%5Bslug%5D=easy-lightbox-wp';

	/**
	 * The plugin's changelog on WordPress.org, for when the API cannot be read.
	 *
	 * @var string
	 */
	const PAGE_URL = 'https://wordpress.org/plugins/easy-lightbox-wp/#developers';

	/**
	 * How long a failed read is remembered, in seconds.
	 *
	 * @var int
	 */
	const RETRY_AFTER = 15 * MINUTE_IN_SECONDS;

	/**
	 * Request timeout, in seconds.
	 *
	 * @var int
	 */
	const TIMEOUT = 10;

	/**
	 * The changelog as HTML, or '' when WordPress.org could not be read.
	 *
	 * @return string
	 */
	public static function html(): string {
		$cached = get_transient( self::TRANSIENT );
		if ( is_string( $cached ) ) {
			return $cached;
		}

		$response = wp_safe_remote_get( self::ENDPOINT, array( 'timeout' => self::TIMEOUT ) );
		$html     = ! is_wp_error( $response ) && 200 === (int) wp_remote_retrieve_response_code( $response )
			? self::from_body( (string) wp_remote_retrieve_body( $response ) )
			: '';

		set_transient( self::TRANSIENT, $html, '' === $html ? self::RETRY_AFTER : DAY_IN_SECONDS );

		return $html;
	}

	/**
	 * The changelog in a plugins API response, sanitized; '' when it holds none.
	 *
	 * Pure, so `verify-changelog.php` can pin it without a request.
	 *
	 * @param string $body Response body.
	 * @return string
	 */
	public static function from_body( string $body ): string {
		$data      = json_decode( $body, true );
		$changelog = is_array( $data ) ? ( $data['sections']['changelog'] ?? '' ) : '';

		return is_string( $changelog ) ? trim( wp_kses_post( $changelog ) ) : '';
	}
}
