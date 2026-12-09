/**
 * Gallery block InspectorControls — the side options panel.
 *
 * Panel structure mirrors the Figma design (single source of truth):
 *   1. Layout Settings   — LAYOUT-AWARE. Its layout-specific controls swap with
 *      the active layout via the `layoutControls()` seam (columns vs. row
 *      height, …); the rest (gaps, order, click action, ajax toggle) are
 *      universal and shared across every layout.
 *   2. Ajax Pagination  — only while Layout Settings' "Ajax Pagination" toggle
 *      is on, and directly under it, next to the toggle that revealed it.
 *   3..N Universal panels — Image & Video, Content, Image Click Action,
 *      Advanced. These work across all layouts; the seam keeps them
 *      extensible so any could take layout-specific controls later.
 *   +  Image Filter & Search — a locked Pro teaser (`ProPanel`), mounted where
 *      Pro mounts its working panel so both inspectors share one shape.
 *
 * An album (§26) gets Layout, Album and Advanced Settings only, as in Pro — see
 * PANELS in ./album/kinds.js for why each other panel is dropped (the server holds
 * the matching values: `GalleriesProvider::locked_options()`). Its Layout Settings
 * describe the layout the page draws (`clampAttributes()`: a Pro album's Metro is
 * Grid here), and their Change Layout opens the album's own picker — Grid, and
 * Metro as a lock (`albumLayoutPicker()`).
 *
 * Built from the shared `@shaped-gallery/components` control library — the
 * responsive controls own per-device read/write internally, so this panel stays
 * declarative. Each universal panel is a self-contained module under ./panels/.
 *
 * Every panel sits in one `PanelAccordion`, so only one is open at a time:
 * opening a panel closes the one that was open.
 */
import { InspectorControls } from '@wordpress/block-editor';
import { Suspense } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	ChildPanelBody,
	PanelAccordion,
	SPRangeControl,
	SelectField,
	Toggle,
} from '@shaped-gallery/components';
import { layoutControls } from '@shaped-gallery/layouts/controls';
import LayoutSource from './LayoutSource';
import GalleryInfo from './panels/GalleryInfo';
import ImageVideoSettings from './panels/ImageVideoSettings';
import ContentSettings from './panels/ContentSettings';
import ClickActionSettings from './panels/ClickActionSettings';
import AjaxPaginationSettings from './panels/AjaxPaginationSettings';
import AdvancedSettings from './panels/AdvancedSettings';
import ProImageFilterSearch from './panels/ProImageFilterSearch';
import AlbumSettings from './panels/AlbumSettings';
import { albumLayoutPicker } from './album/layoutPicker';
import { isAlbum, panelsFor } from './album/kinds';
import { clampAttributes } from '@shaped-gallery/components/pro/features';

/**
 * @param {Object}       props
 * @param {Object}       props.attributes      Block attributes.
 * @param {Function}     props.setAttributes   setAttributes.
 * @param {?JSX.Element} [props.info]          The section under the block card, in place
 *                                             of GalleryInfo: a placement names the saved
 *                                             post it shows, which the block doesn't know.
 * @param {?Function}    [props.onApplyLayout] A gallery's Change Layout, the toolbar's own
 *                                             handler (it also closes the first-paint
 *                                             picker); a plain write by default.
 * @param {?Object}      [props.layoutPopover] The toolbar's Change Layout panel
 *                                             (`useLayoutPopover()`), which the panel's
 *                                             link opens in the toolbar's place.
 * @param {?Object}      [props.albumName]     A placement's album name, `{ value, onChange }`,
 *                                             shown first in Album Settings; the album's own
 *                                             editor has core's title instead.
 * @return {JSX.Element} Inspector.
 */
export default function Inspector( {
	attributes,
	setAttributes,
	info = null,
	onApplyLayout = null,
	layoutPopover = null,
	albumName = null,
} ) {
	const {
		horizontalGap,
		verticalGap,
		order,
		ajaxPagination,
	} = attributes;

	// Which panels this block's item source supports.
	const panels = panelsFor( attributes );
	const album = isAlbum( attributes );

	// The layout the page draws. For an album that is the capability map's answer —
	// a Pro album's stored Metro renders as Grid — so the panel describes the page,
	// not the stored value, which stays untouched for Pro (§26).
	const layout = album ? clampAttributes( attributes ).layout : attributes.layout;

	// The active layout's own inline controls (rendered inside Layout Settings).
	const LayoutControls = layoutControls( layout );

	// What the panel's Change Layout opens: the toolbar's picker, with the same writes.
	const picker = album
		? albumLayoutPicker( attributes.layout, setAttributes )
		: { value: layout, onApply: onApplyLayout || ( ( next ) => setAttributes( { layout: next } ) ) };

	return (
		<InspectorControls>
			<PanelAccordion>
				{ /* Renders directly under Gutenberg's block card: docs link and the
				   gallery's permanent shortcode (gallery CPT only). */ }
				{ info || <GalleryInfo /> }

				<ChildPanelBody
					title={ __( 'Layout Settings', 'easy-lightbox-wp' ) }
					initialOpen={ true }
				>
					<LayoutSource layout={ layout } picker={ picker } shared={ layoutPopover } />

					<Suspense fallback={ null }>
						<LayoutControls attributes={ attributes } setAttributes={ setAttributes } />
					</Suspense>

					<SPRangeControl
						label={ __( 'Horizontal Gap', 'easy-lightbox-wp' ) }
						attributesKey="horizontalGap"
						attributes={ horizontalGap }
						setAttributes={ setAttributes }
						responsive
						units={ [ 'px', '%', 'em' ] }
						globalSteps
						sideAxisIcon="horizontal"
						min={ 0 }
						max={ 60 }
						defaultValue={ { desktop: 15, tablet: 15, mobile: 15 } }
					/>
					<SPRangeControl
						label={ __( 'Vertical Gap', 'easy-lightbox-wp' ) }
						attributesKey="verticalGap"
						attributes={ verticalGap }
						setAttributes={ setAttributes }
						responsive
						units={ [ 'px', '%', 'em' ] }
						globalSteps
						sideAxisIcon="vertical"
						min={ 0 }
						max={ 60 }
						defaultValue={ { desktop: 15, tablet: 15, mobile: 15 } }
					/>

					<SelectField
						label={ __( 'Order', 'easy-lightbox-wp' ) }
						attributesKey="order"
						attributes={ order }
						setAttributes={ setAttributes }
						items={ [
							{ label: __( 'Default', 'easy-lightbox-wp' ), value: 'default' },
							{ label: __( 'Random', 'easy-lightbox-wp' ), value: 'random' },
						] }
						flexStyle={ true }
					/>

					{ panels.pagination && (
						<Toggle
							label={ __( 'Ajax Pagination', 'easy-lightbox-wp' ) }
							checked={ !! ajaxPagination?.enable }
							onChange={ ( v ) =>
								setAttributes( { ajaxPagination: { ...ajaxPagination, enable: v } } )
							}
						/>
					) }
				</ChildPanelBody>

				{ panels.album && <AlbumSettings attributes={ attributes } setAttributes={ setAttributes } name={ albumName } /> }

				{ /* Ajax Pagination panel — shown only when the Layout Settings
				   "Ajax Pagination" toggle is enabled, and mounted straight under that
				   panel so it opens next to the toggle that revealed it rather than
				   four panels further down. */ }
				{ panels.pagination && ajaxPagination?.enable && (
					<AjaxPaginationSettings attributes={ attributes } setAttributes={ setAttributes } />
				) }

				{ /* Universal panels — shared across every layout; each owns editor UI
				   + attribute writes only. Where a panel's rendering has landed, the
				   consumers are named in that panel's own header (see ./panels/*). */ }
				{ panels.imageVideo && (
					<ImageVideoSettings attributes={ attributes } setAttributes={ setAttributes } />
				) }

				{ panels.content && <ContentSettings attributes={ attributes } setAttributes={ setAttributes } /> }

				{ /* Image Click Action — always mounted. It owns the Click Action Type
				   control itself, so gating it on that value would make "None" a
				   one-way door; it reveals the Lightbox note when relevant. */ }
				{ panels.clickAction && (
					<ClickActionSettings attributes={ attributes } setAttributes={ setAttributes } />
				) }

				{ /* Locked Pro teaser — where Pro mounts its working panel. Writes nothing
				   (see the panel's own header). */ }
				{ panels.filterSearch && <ProImageFilterSearch /> }

				<AdvancedSettings attributes={ attributes } setAttributes={ setAttributes } />
			</PanelAccordion>
		</InspectorControls>
	);
}
