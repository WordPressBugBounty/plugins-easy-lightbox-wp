<?php
/**
 * Admin orchestrator.
 *
 * @package ShapedPlugin\ShapedGallery
 */

namespace ShapedPlugin\ShapedGallery\Admin;

// If this file is called directly, abort.
if ( ! defined( 'WPINC' ) ) {
	die;
}

/**
 * Wires up the admin menu and admin-only behaviours.
 */
class Admin {

	/**
	 * The single settings option.
	 *
	 * Kept as an alias of {@see Settings::OPTION} so existing callers keep working;
	 * the shape and the sanitizer live on Settings.
	 *
	 * @var string
	 */
	const SETTINGS_OPTION = Settings::OPTION;

	/**
	 * Hook registration.
	 *
	 * @return void
	 */
	public function hooks(): void {
		/*
		 * `init`, and OUTSIDE the is_admin() guard below, because the Settings screen
		 * saves through core's /wp/v2/settings: a REST request is not is_admin() and
		 * never fires admin_init, so registering there left the option unexposed —
		 * the endpoint silently dropped the unknown key and answered 200 with nothing
		 * saved.
		 */
		add_action( 'init', array( $this, 'register_settings' ) );

		/*
		 * The other half of Settings::sanitize()'s lock, and outside the guard below
		 * for the same reason: the write it protects arrives over REST.
		 * `update_option_{$option}` is the write's own completion; `shutdown` covers
		 * the two paths that never fire it — update_option() returning early on an
		 * unchanged value, and the first-ever save taking the add_option() branch.
		 */
		add_filter( 'rest_pre_dispatch', array( SettingsLock::class, 'lock_rest_write' ), 10, 3 );

		// Priority 1: the row is already committed, so the lock is given back before
		// whatever else listens to the save, and is not held for the length of that
		// listener's work.
		add_action( 'update_option_' . self::SETTINGS_OPTION, array( SettingsLock::class, 'release' ), 1, 0 );
		add_action( 'shutdown', array( SettingsLock::class, 'release' ), 10, 0 );

		if ( ! is_admin() ) {
			return;
		}

		( new Menu() )->hooks();
		( new Dashboard() )->hooks();
		( new GalleryEditor() )->hooks();

		// Shared ShapedPlugin offer notice: loaded before `init` picks the newest copy.
		require_once SHAPED_GALLERY_PATH . 'src/Admin/offer-notice/shapedplugin-offer-notice.php';
		add_action( 'init', array( $this, 'register_offer_notice' ) );

		add_filter( 'plugin_action_links_' . SHAPED_GALLERY_BASENAME, array( $this, 'action_links' ) );
	}

	/**
	 * Register the settings option.
	 *
	 * Exposed through core's own `/wp/v2/settings` endpoint rather than a route of our
	 * own: it already enforces `manage_options` for both reads and writes, so the
	 * Settings screen needs no new write surface (§9).
	 *
	 * `additionalProperties` is false — the schema states exactly the keys the screen
	 * writes, and Settings::sanitize() allow-lists the same set, so an unknown
	 * property is rejected at the edge instead of being stored.
	 *
	 * @return void
	 */
	public function register_settings(): void {
		register_setting(
			'shaped_gallery_settings_group',
			self::SETTINGS_OPTION,
			array(
				'type'              => 'object',
				'sanitize_callback' => array( Settings::class, 'sanitize' ),
				'default'           => Settings::defaults(),
				'show_in_rest'      => array(
					'schema' => array(
						'type'                 => 'object',
						'additionalProperties' => false,
						'properties'           => array(

							/*
							 * Type only, no minimum/maximum: the schema is validated
							 * BEFORE the sanitize callback runs, so bounds here would
							 * reject an out-of-range value with a 400 instead of letting
							 * Settings::clamp_timeout() fold it into range — which is the
							 * friendlier behaviour and the one the sanitizer is built for.
							 */
							'cleanupOnDeletion' => array( 'type' => 'boolean' ),
							'cacheTimeout'      => array( 'type' => 'integer' ),
							'browserCaching'    => array( 'type' => 'boolean' ),
							'debugPerformance'  => array( 'type' => 'boolean' ),
							'retinaImages'      => array( 'type' => 'boolean' ),
							'liveChatSupport'   => array( 'type' => 'boolean' ),

							/*
							 * The module branches are open objects on purpose. Their
							 * shapes belong to the modules themselves (ModuleRegistry,
							 * IntegrationRegistry, Modules\Lightbox) and every one of
							 * those sanitizers is a strict allow-list, so
							 * restating each nested key here would be a second schema
							 * to keep in step — and a stale one would reject a valid
							 * write with a 400 the user cannot act on.
							 *
							 * `additionalProperties` MUST be stated. register_setting()
							 * runs rest_default_additional_properties_to_false() over
							 * the whole schema, which recurses into every object that
							 * does not declare it — so a bare `type => object` here
							 * inherits `false` with no `properties` to allow, and the
							 * endpoint rejects every key the panel sends.
							 */
							'modules'           => array(
								'type'                 => 'object',
								'additionalProperties' => true,
							),
							'integrations'      => array(
								'type'                 => 'object',
								'additionalProperties' => true,
							),
							'lightbox'          => array(
								'type'                 => 'object',
								'additionalProperties' => true,
							),
						),
					),
				),
			)
		);
	}

	/**
	 * Add a "Getting Started" quick link on the plugins screen, and a "Go Pro" link
	 * after Deactivate that names the current Pro offer while it runs.
	 *
	 * Getting Started is deliberately in place of an activation redirect: it is
	 * discoverable at the same moment, with none of the bulk-activation, WP-CLI and
	 * network-activation guard code a redirect would need. There is no "Galleries"
	 * link beside it: the plugin's own admin menu already leads there, and a row of
	 * links reads as clutter next to core's own.
	 *
	 * @param array $links Existing links.
	 * @return array
	 */
	public function action_links( array $links ): array {
		$custom = array(
			sprintf(
				'<a href="%s">%s</a>',
				esc_url( Dashboard::page_url() ),
				esc_html__( 'Getting Started', 'easy-lightbox-wp' )
			),
		);

		$links = array_merge( $custom, $links );

		// Last, after Deactivate: the one link on the row that leaves the site, so it
		// opens in a new tab. Inline style because the plugins screen loads no
		// stylesheet of ours; the colour is the shared Pro accent.
		$links['go_pro'] = sprintf(
			'<a href="%1$s" target="_blank" rel="noopener noreferrer" style="color:%2$s;font-weight:700;">%3$s%4$s</a>',
			esc_url( DashboardConfig::pro_url( DashboardConfig::PRO_FROM_ACTION_LINK ) ),
			esc_attr( DashboardConfig::PRO_ACCENT ),
			esc_html__( 'Go Pro', 'easy-lightbox-wp' ),
			self::offer_badge( DashboardConfig::pro_offer() )
		);

		return $links;
	}

	/**
	 * The "Go Pro" link's offer pill, or '' when there is no offer to name.
	 *
	 * The inspector's pill (`ProNotice` `showOffer`) in PHP: the same copy, the same
	 * colours, from the same schedule ({@see DashboardConfig::pro_offer()}), so this
	 * row stops naming a discount at the moment the editor does. It goes inside the
	 * link, so the row keeps one click target and the offer is part of its name.
	 * Inline styles for the reason the link has them; `inline-block` because an
	 * atomic inline does not inherit its parent's text decoration, so the link's
	 * hover underline stops at the words.
	 *
	 * Decided when the screen renders. The plugins screen loads no script of ours,
	 * so one left open across the cutoff keeps the pill until it is reloaded; the
	 * editor, which stays open for long stretches, also checks the end on its own
	 * clock.
	 *
	 * Pure, so the verifier can run it against fixed moments.
	 *
	 * @param array<string,int> $offer {@see DashboardConfig::pro_offer()}'s shape.
	 * @return string Markup, escaped.
	 */
	public static function offer_badge( array $offer ): string {
		if ( empty( $offer['percent'] ) ) {
			return '';
		}

		return sprintf(
			' <span style="display:inline-block;padding:0 6px;border:1px solid %1$s;border-radius:9999px;background:%2$s;color:%3$s;font-size:11px;font-weight:600;line-height:16px;white-space:nowrap;">%4$s</span>',
			esc_attr( DashboardConfig::PRO_BORDER ),
			esc_attr( DashboardConfig::PRO_SURFACE ),
			esc_attr( DashboardConfig::PRO_ACCENT_DEEP ),
			esc_html(
				sprintf(
					/* translators: %d: discount percentage for new customers, e.g. 75. */
					__( 'Up to %d%% off', 'easy-lightbox-wp' ),
					(int) $offer['percent']
				)
			)
		);
	}

	/**
	 * Register this plugin's offer with the shared ShapedPlugin offer notice.
	 *
	 * The library is byte-identical in every ShapedPlugin free plugin and the newest
	 * copy loads, so only one notice renders site-wide and one dismiss hides a
	 * campaign for all of them. On this plugin's own screens — the gallery post type
	 * and the dashboard pages, whose notice sweep keeps it
	 * ({@see Dashboard::is_shared_notice()}) — it shows this plugin's offer.
	 * The submenu prefix comes from the "ShapedGallery" menu title. On `init`, so
	 * the strings are translated after the text domain loads.
	 *
	 * @return void
	 */
	public function register_offer_notice(): void {
		\ShapedPlugin_Offer_Notice::register(
			array(
				'slug'       => 'easy-lightbox-wp',
				'icon'       => SHAPED_GALLERY_URL . 'assets/img/offer-notice-icon.webp',
				'post_types' => array( SHAPED_GALLERY_POST_TYPE ),
				'screen_ids' => array( 'toplevel_page_' . Menu::SLUG, 'shapedgallery_page_' . Menu::SLUG ),
				'campaign'   => array(
					'id'       => 'holiday-2026',
					'start'    => '2026-12-22T00:00:00-05:00',
					'end'      => '2027-01-07T20:59:59-05:00', // 3h before the store sale ends.
					'type'     => 'bar',
					'name'     => 'ShapedGallery Pro',
					'discount' => '50%',
					'link'     => DashboardConfig::OFFER_NOTICE_URL,
					'strings'  => array(
						'heading' => __( 'Holiday & New Year Sale:', 'easy-lightbox-wp' ),
						/* translators: 1: Pro plugin name, 2: discount, e.g. 50% */
						'message' => __( 'get %1$s at up to <strong>%2$s off</strong>.', 'easy-lightbox-wp' ),
						'button'  => __( 'Upgrade now', 'easy-lightbox-wp' ),
						'dismiss' => __( 'Dismiss this offer', 'easy-lightbox-wp' ),
						'label'   => __( 'Holiday sale offer', 'easy-lightbox-wp' ),
					),
				),
			)
		);
	}
}
