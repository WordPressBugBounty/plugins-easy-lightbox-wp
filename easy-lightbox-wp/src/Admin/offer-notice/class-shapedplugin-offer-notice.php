<?php
/**
 * ShapedPlugin offer notice: one notice per admin page across all ShapedPlugin plugins.
 *
 * Copies of one version must be byte-identical. Any change: bump VERSION here and in the loader.
 * register() args are additive only: never rename or remove one.
 *
 * @package ShapedPlugin
 * @author  ShapedPlugin <support@shapedplugin.com>
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Exit if accessed directly.
}

if ( ! class_exists( 'ShapedPlugin_Offer_Notice', false ) ) {

	/**
	 * Shared offer notice registry and renderer.
	 */
	final class ShapedPlugin_Offer_Notice {

		/**
		 * Version. Bump with the loader's.
		 */
		const VERSION = '1.0.0';

		/**
		 * Option: dismissed campaign id => time.
		 */
		const OPTION_KEY = 'shapedplugin_offer_notice_dismissed';

		/**
		 * AJAX and nonce action.
		 */
		const AJAX_ACTION = 'shapedplugin_offer_notice_dismiss';

		/**
		 * Supported types.
		 */
		const TYPES = array( 'bar', 'image' );

		/**
		 * Singleton instance.
		 *
		 * @var self|null
		 */
		private static $instance = null;

		/**
		 * Offers by plugin slug.
		 *
		 * @var array
		 */
		private $offers = array();

		/**
		 * Notice printed.
		 *
		 * @var bool
		 */
		private $rendered = false;

		/**
		 * Constructor.
		 */
		private function __construct() {
			add_action( 'admin_notices', array( $this, 'render' ) );
			add_action( 'wp_ajax_' . self::AJAX_ACTION, array( $this, 'dismiss' ) );
		}

		/**
		 * Get the singleton instance.
		 *
		 * @return self
		 */
		public static function instance() {
			if ( null === self::$instance ) {
				self::$instance = new self();
			}

			return self::$instance;
		}

		/**
		 * Register a plugin's offer. Call on init.
		 *
		 * @param array $args {
		 *     Offer.
		 *
		 *     @type string $slug       Plugin slug. Required.
		 *     @type string $icon       Icon URL (bar), 56x56.
		 *     @type array  $post_types Plugin's post types (own screens win).
		 *     @type array  $screen_ids Plugin's screen ID prefixes.
		 *     @type array  $campaign {
		 *         @type string $id       Campaign id, e.g. 'holiday-2026'. Required.
		 *         @type string $start    ISO 8601 with offset. Required.
		 *         @type string $end      ISO 8601 with offset. Required.
		 *         @type string $link     Offer URL. Required.
		 *         @type string $type     'bar' or 'image'. Default 'bar'.
		 *         @type string $name     Pro name. Required for bar.
		 *         @type string $discount Default '50%'.
		 *         @type string $image    Banner URL. Required for image.
		 *         @type int    $width    Banner width (image).
		 *         @type int    $height   Banner height (image).
		 *         @type array  $strings  heading, message, button, alt, dismiss, label. English if missing.
		 *     }
		 * }
		 * @return void
		 */
		public static function register( array $args ) {
			$args = wp_parse_args(
				$args,
				array(
					'slug'       => '',
					'icon'       => '',
					'post_types' => array(),
					'screen_ids' => array(),
					'campaign'   => array(),
				)
			);

			$campaign = wp_parse_args(
				(array) $args['campaign'],
				array(
					'id'       => '',
					'start'    => '',
					'end'      => '',
					'link'     => '',
					'type'     => 'bar',
					'name'     => '',
					'discount' => '50%',
					'image'    => '',
					'width'    => 0,
					'height'   => 0,
					'strings'  => array(),
				)
			);

			$campaign['id']       = sanitize_key( $campaign['id'] );
			$campaign['start_ts'] = strtotime( (string) $campaign['start'] );
			$campaign['end_ts']   = strtotime( (string) $campaign['end'] );

			if ( '' === $args['slug'] || '' === $campaign['id'] || '' === $campaign['link'] || ! $campaign['start_ts'] || ! $campaign['end_ts'] ) {
				return;
			}

			if ( ! in_array( $campaign['type'], self::TYPES, true ) ) {
				return;
			}

			if ( ( 'bar' === $campaign['type'] && '' === $campaign['name'] ) || ( 'image' === $campaign['type'] && '' === $campaign['image'] ) ) {
				return;
			}

			$args['campaign'] = $campaign;

			self::instance()->offers[ $args['slug'] ] = $args;
		}

		/**
		 * English fallback strings.
		 *
		 * @return array
		 */
		private static function default_strings() {
			return array(
				'heading' => 'Limited-time offer:',
				// 1: Pro name, 2: discount.
				'message' => 'get %1$s at up to <strong>%2$s off</strong>.',
				'button'  => 'Upgrade now',
				'alt'     => 'Limited-time offer',
				'dismiss' => 'Dismiss this offer',
				'label'   => 'Limited-time offer',
			);
		}

		/**
		 * Campaign strings with English fallbacks.
		 *
		 * @param array $campaign Registered campaign.
		 * @return array
		 */
		private function strings( $campaign ) {
			$defaults = self::default_strings();
			$strings  = array_intersect_key( (array) $campaign['strings'], $defaults );
			$strings  = array_filter(
				$strings,
				function ( $value ) {
					return is_string( $value ) && '' !== $value;
				}
			);

			return array_merge( $defaults, $strings );
		}

		/**
		 * Bar message with name and discount.
		 *
		 * @param string $format   Format: %1$s name, %2$s discount.
		 * @param array  $campaign Registered campaign.
		 * @return string HTML, only <strong> allowed.
		 */
		private function message( $format, $campaign ) {
			$name     = esc_html( $campaign['name'] );
			$discount = esc_html( $campaign['discount'] );

			// Broken translation: PHP 8 throws, PHP 7.4 returns false. Fall back to English.
			try {
				$message = sprintf( $format, $name, $discount );
			} catch ( Throwable $e ) {
				$message = false;
			}

			if ( ! is_string( $message ) || '' === $message ) {
				$defaults = self::default_strings();
				$message  = sprintf( $defaults['message'], $name, $discount );
			}

			return wp_kses( $message, array( 'strong' => array() ) );
		}

		/**
		 * Campaign is live.
		 *
		 * @param array $campaign Registered campaign.
		 * @return bool
		 */
		private function is_live( $campaign ) {
			$now  = time();
			$live = $now >= $campaign['start_ts'] && $now <= $campaign['end_ts'];

			/**
			 * Filters whether a campaign is live.
			 *
			 * @param bool   $live        Inside the campaign window.
			 * @param string $campaign_id Campaign id.
			 */
			return (bool) apply_filters( 'shapedplugin_offer_notice_active', $live, $campaign['id'] );
		}

		/**
		 * Dismissed campaigns.
		 *
		 * @return array
		 */
		private function dismissed() {
			$dismissed = get_option( self::OPTION_KEY, array() );

			return is_array( $dismissed ) ? $dismissed : array();
		}

		/**
		 * Live, not dismissed offers.
		 *
		 * @return array
		 */
		private function candidates() {
			$candidates = array();
			$dismissed  = null;

			foreach ( $this->offers as $slug => $offer ) {
				if ( ! $this->is_live( $offer['campaign'] ) ) {
					continue;
				}

				// Read option only if something is live.
				if ( null === $dismissed ) {
					$dismissed = $this->dismissed();
				}

				if ( ! isset( $dismissed[ $offer['campaign']['id'] ] ) ) {
					$candidates[ $slug ] = $offer;
				}
			}

			return $candidates;
		}

		/**
		 * Pick one offer: own screen wins, else random.
		 *
		 * @param WP_Screen|null $screen Current admin screen.
		 * @param array          $offers Candidate offers.
		 * @return array
		 */
		private function pick( $screen, $offers ) {
			if ( $screen ) {
				foreach ( $offers as $offer ) {
					if ( $screen->post_type && in_array( $screen->post_type, (array) $offer['post_types'], true ) ) {
						return $offer;
					}

					foreach ( (array) $offer['screen_ids'] as $prefix ) {
						if ( $prefix && 0 === strpos( $screen->id, $prefix ) ) {
							return $offer;
						}
					}
				}
			}

			return $offers[ array_rand( $offers ) ];
		}

		/**
		 * Render the notice.
		 *
		 * @return void
		 */
		public function render() {
			// Once per page.
			if ( $this->rendered || empty( $this->offers ) || ! current_user_can( 'manage_options' ) ) {
				return;
			}

			$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
			if ( $screen && method_exists( $screen, 'is_block_editor' ) && $screen->is_block_editor() ) {
				return;
			}

			$offers = $this->candidates();
			if ( empty( $offers ) ) {
				return;
			}

			$this->rendered = true;

			$offer    = $this->pick( $screen, $offers );
			$campaign = $offer['campaign'];
			$type     = $campaign['type'];
			$strings  = $this->strings( $campaign );
			?>
			<style>
				#shapedplugin-offer-notice {
					position: relative;
					/* Full row in flex/grid headers. */
					flex: 1 1 100%;
					grid-column: 1 / -1;
					box-sizing: border-box;
					margin: 12px 20px 14px 2px;
				}
				.wrap #shapedplugin-offer-notice {
					margin: 12px 0 14px;
				}
				/* Hidden until placed: no layout jump. */
				.js #shapedplugin-offer-notice:not(.spon-placed) {
					display: none;
				}
				#shapedplugin-offer-notice .spon-close {
					position: absolute;
					display: flex;
					align-items: center;
					justify-content: center;
					width: 24px;
					height: 24px;
					padding: 0;
					border: 0;
					border-radius: 50%;
					cursor: pointer;
					transition: color 0.2s ease, background-color 0.2s ease;
				}
				#shapedplugin-offer-notice .spon-close:focus {
					box-shadow: none;
					outline: 0;
				}
				#shapedplugin-offer-notice .spon-close svg {
					width: 10px;
					height: 10px;
				}
				@media (prefers-reduced-motion: reduce) {
					#shapedplugin-offer-notice .spon-close {
						transition: none;
					}
				}
				<?php if ( 'bar' === $type ) : ?>
				#shapedplugin-offer-notice.spon-type-bar {
					display: flex;
					align-items: center;
					gap: 12px;
					min-height: 52px;
					padding-block: 6px;
					padding-inline: 16px 36px;
					border: 1px solid #e4e1e2;
					border-inline-start: 4px solid #8e1a3c;
					border-radius: 4px;
					background: #fff;
					box-shadow: none;
					color: #1d2327;
					font-size: 14.5px;
					line-height: 1.3;
				}
				#shapedplugin-offer-notice .spon-icon {
					flex: none;
					width: 28px;
					height: 28px;
					overflow: hidden;
					border-radius: 7px;
					background: #fff;
				}
				#shapedplugin-offer-notice .spon-icon img {
					display: block;
					width: 100%;
					height: 100%;
				}
				#shapedplugin-offer-notice .spon-text {
					min-width: 0;
					margin: 0;
					padding: 0;
					font-size: inherit;
					line-height: inherit;
				}
				#shapedplugin-offer-notice .spon-text b {
					color: #8e1a3c;
				}
				#shapedplugin-offer-notice .spon-text strong {
					font-weight: 700;
				}
				#shapedplugin-offer-notice .spon-cta {
					flex: none;
					display: inline-flex;
					align-items: center;
					gap: 6px;
					height: 38px;
					margin-inline-start: auto;
					padding: 0 16px;
					border-radius: 6px;
					background: #8e1a3c;
					box-shadow: none;
					color: #fff;
					font-size: 13.5px;
					font-weight: 600;
					line-height: 1;
					text-decoration: none;
					transition: transform 0.2s ease, background-color 0.2s ease;
				}
				#shapedplugin-offer-notice .spon-cta:hover,
				#shapedplugin-offer-notice .spon-cta:focus {
					background: #7a1636;
					color: #fff;
				}
				#shapedplugin-offer-notice .spon-cta:hover {
					transform: translateY(-1px);
				}
				#shapedplugin-offer-notice .spon-cta:focus {
					box-shadow: none;
					outline: 0;
				}
				#shapedplugin-offer-notice .spon-cta:focus-visible {
					outline: 2px solid #8e1a3c;
					outline-offset: 2px;
				}
				#shapedplugin-offer-notice .spon-cta svg {
					flex: none;
					transition: transform 0.2s ease;
				}
				#shapedplugin-offer-notice .spon-cta:hover svg {
					transform: translateX(3px);
				}
				.rtl #shapedplugin-offer-notice .spon-cta svg {
					transform: scaleX(-1);
				}
				.rtl #shapedplugin-offer-notice .spon-cta:hover svg {
					transform: scaleX(-1) translateX(3px);
				}
				/* Close: centred in end gutter. */
				#shapedplugin-offer-notice.spon-type-bar .spon-close {
					top: 50%;
					inset-inline-end: 6px;
					margin: -12px 0 0;
					background: transparent;
					color: #8c8f94;
				}
				#shapedplugin-offer-notice.spon-type-bar .spon-close:hover {
					color: #8e1a3c;
				}
				#shapedplugin-offer-notice.spon-type-bar .spon-close:focus-visible {
					outline: 2px solid #8e1a3c;
				}
				/* Mobile: button below text. */
				@media screen and (max-width: 782px) {
					#shapedplugin-offer-notice.spon-type-bar {
						flex-wrap: wrap;
						gap: 10px 12px;
						padding-block: 12px;
						padding-inline: 14px 40px;
					}
					/* Row minus icon + gap. */
					#shapedplugin-offer-notice .spon-text {
						flex: 1 1 calc(100% - 40px);
					}
					#shapedplugin-offer-notice .spon-cta {
						margin-inline-start: 40px;
					}
					#shapedplugin-offer-notice.spon-type-bar .spon-close {
						top: 6px;
						width: 32px;
						height: 32px;
						margin: 0;
					}
				}
				@media (prefers-reduced-motion: reduce) {
					#shapedplugin-offer-notice .spon-cta,
					#shapedplugin-offer-notice .spon-cta svg {
						transition: none;
					}
					#shapedplugin-offer-notice .spon-cta:hover,
					#shapedplugin-offer-notice .spon-cta:hover svg {
						transform: none;
					}
					.rtl #shapedplugin-offer-notice .spon-cta:hover svg {
						transform: scaleX(-1);
					}
				}
				<?php else : ?>
				/* Image banner. */
				#shapedplugin-offer-notice.spon-type-image {
					display: block;
					padding: 0;
					border: 0;
					background: transparent;
					box-shadow: none;
					line-height: 0;
				}
				#shapedplugin-offer-notice .spon-link {
					display: block;
				}
				#shapedplugin-offer-notice .spon-link:focus {
					box-shadow: none;
					outline: 0;
				}
				#shapedplugin-offer-notice .spon-link:focus-visible {
					outline: 2px solid #2271b1;
					outline-offset: 2px;
				}
				#shapedplugin-offer-notice .spon-banner {
					display: block;
					width: 100%;
					max-width: none;
					height: auto;
				}
				#shapedplugin-offer-notice.spon-type-image .spon-close {
					top: 8px;
					inset-inline-end: 8px;
					margin: 0;
					background: rgba(0, 0, 0, 0.45);
					color: #fff;
				}
				#shapedplugin-offer-notice.spon-type-image .spon-close:hover {
					background: rgba(0, 0, 0, 0.75);
				}
				#shapedplugin-offer-notice.spon-type-image .spon-close:focus-visible {
					outline: 2px solid #fff;
				}
				<?php endif; ?>
			</style>
			<div id="shapedplugin-offer-notice" class="notice spon-notice spon-type-<?php echo esc_attr( $type ); ?>" role="region" aria-label="<?php echo esc_attr( $strings['label'] ); ?>">
				<?php if ( 'bar' === $type ) : ?>
					<?php if ( '' !== $offer['icon'] ) : ?>
						<span class="spon-icon"><img src="<?php echo esc_url( $offer['icon'] ); ?>" alt="" width="28" height="28"></span>
					<?php endif; ?>
					<p class="spon-text"><b><?php echo esc_html( $strings['heading'] ); ?></b> <?php echo $this->message( $strings['message'], $campaign ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped and passed through wp_kses() in message(). ?></p>
					<a class="spon-cta" href="<?php echo esc_url( $campaign['link'] ); ?>" target="_blank" rel="noopener"><?php echo esc_html( $strings['button'] ); ?><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
				<?php else : ?>
					<a class="spon-link" href="<?php echo esc_url( $campaign['link'] ); ?>" target="_blank" rel="noopener">
						<img class="spon-banner" src="<?php echo esc_url( $campaign['image'] ); ?>" alt="<?php echo esc_attr( $strings['alt'] ); ?>"<?php echo ( $campaign['width'] && $campaign['height'] ) ? ' width="' . absint( $campaign['width'] ) . '" height="' . absint( $campaign['height'] ) . '"' : ''; ?>>
					</a>
				<?php endif; ?>
				<button type="button" class="spon-close" aria-label="<?php echo esc_attr( $strings['dismiss'] ); ?>"
					data-action="<?php echo esc_attr( self::AJAX_ACTION ); ?>"
					data-campaign="<?php echo esc_attr( $campaign['id'] ); ?>"
					data-nonce="<?php echo esc_attr( wp_create_nonce( self::AJAX_ACTION ) ); ?>"
					data-ajax-url="<?php echo esc_url( admin_url( 'admin-ajax.php' ) ); ?>">
					<svg viewBox="0 0 12 12" fill="none" aria-hidden="true" focusable="false"><path d="M1 1l10 10M11 1L1 11" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
				</button>
			</div>
			<script>
				( function () {
					var notice = document.getElementById( 'shapedplugin-offer-notice' );
					var button = notice ? notice.querySelector( '.spon-close' ) : null;
					if ( ! button ) {
						return;
					}
					var observer = null;
					// Same spot as core notices: after .wp-header-end, else first .wrap h1/h2.
					var findTarget = function () {
						var end = document.querySelector( '.wp-header-end' );
						if ( end ) {
							return end;
						}
						var heading = document.querySelector( '.wrap h1, .wrap h2' );
						var next = heading ? heading.nextElementSibling : null;
						while ( next && ( next === notice || next.matches( '.page-title-action, .subtitle' ) ) ) {
							next = next.nextElementSibling;
						}
						// Use heading only once its next sibling is parsed.
						return next ? heading : null;
					};
					// Place while parsing, before paint.
					var place = function ( final ) {
						var target = findTarget();
						if ( target && target.nextElementSibling !== notice ) {
							target.parentNode.insertBefore( notice, target.nextSibling );
						}
						if ( target || final ) {
							notice.classList.add( 'spon-placed' );
						}
						return !! target && target.classList.contains( 'wp-header-end' );
					};
					if ( ! place( false ) && window.MutationObserver ) {
						observer = new MutationObserver( function () {
							if ( place( !! document.getElementById( 'wpfooter' ) ) ) {
								observer.disconnect();
							}
						} );
						observer.observe( document.documentElement, { childList: true, subtree: true } );
					}
					document.addEventListener( 'DOMContentLoaded', function () {
						if ( observer ) {
							observer.disconnect();
						}
						place( true );
					} );
					button.addEventListener( 'click', function () {
						var data = new URLSearchParams();
						data.append( 'action', button.getAttribute( 'data-action' ) );
						data.append( 'campaign', button.getAttribute( 'data-campaign' ) );
						data.append( 'nonce', button.getAttribute( 'data-nonce' ) );
						if ( window.fetch ) {
							window.fetch( button.getAttribute( 'data-ajax-url' ), { method: 'POST', credentials: 'same-origin', body: data } ).catch( function () {} );
						}
						notice.style.transition = 'opacity 0.3s ease';
						notice.style.opacity = '0';
						window.setTimeout( function () {
							notice.parentNode && notice.parentNode.removeChild( notice );
						}, 300 );
					} );
				} )();
			</script>
			<?php
		}

		/**
		 * AJAX: dismiss a campaign site-wide.
		 *
		 * @return void
		 */
		public function dismiss() {
			check_ajax_referer( self::AJAX_ACTION, 'nonce' );

			if ( ! current_user_can( 'manage_options' ) ) {
				wp_send_json_error( null, 403 );
			}

			$id = isset( $_POST['campaign'] ) ? sanitize_key( wp_unslash( $_POST['campaign'] ) ) : '';

			// Registered campaigns only.
			$known = wp_list_pluck( wp_list_pluck( $this->offers, 'campaign' ), 'id' );
			if ( '' === $id || ! in_array( $id, $known, true ) ) {
				wp_send_json_error( null, 400 );
			}

			$dismissed        = $this->dismissed();
			$dismissed[ $id ] = time();

			// Drop entries older than a year.
			foreach ( $dismissed as $key => $time ) {
				if ( (int) $time < time() - YEAR_IN_SECONDS ) {
					unset( $dismissed[ $key ] );
				}
			}

			update_option( self::OPTION_KEY, $dismissed );

			wp_send_json_success();
		}
	}

	ShapedPlugin_Offer_Notice::instance();
}
