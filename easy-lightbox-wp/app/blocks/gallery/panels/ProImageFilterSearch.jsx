/**
 * Image Filter & Search — ShapedGallery Pro's panel, shown here as a locked teaser.
 *
 * Pro mounts its working panel at this spot, just above Advanced, so the Free
 * inspector keeps the same shape and the panel is found where a Pro user would
 * look for it. It is WP Carousel Free's locked-panel treatment (`ProPanel`): closed
 * by default, a crown after the title. It reads and writes no attribute — this
 * build has no filter or search runtime, and `GalleryOptions::normalize()` discards
 * `filterSearch` outright.
 *
 * Pro's panel opens on two switches, Image Filter and Image Search; they are drawn
 * here as the kit's locked switches (`ProToggle`), named for what a visitor gets:
 * Category Filter and Live Image Search. This build cannot draw either on the
 * canvas, so each card opens on a picture of the feature at work (`FilterPreview`,
 * `SearchPreview`). The card under them lists the rest of what Pro's panel
 * actually does (`shaped-gallery-pro/app/blocks/gallery/panels/ImageFilterSearch.jsx`),
 * not a wish list: a teaser that promises more than the upgrade delivers is a
 * refund. Its lead-in speaks to those items only — tuning the bar and the box —
 * since helping visitors find an image is what the two switches above it say.
 */
import { __ } from '@wordpress/i18n';
import { ProPanel } from '@shaped-gallery/components';
import { ProToggle } from '@shaped-gallery/components/pro';
import { FEATURE } from '@shaped-gallery/components/pro/features';
import FilterPreview from '../filter-search/FilterPreview';
import SearchPreview from '../filter-search/SearchPreview';

/**
 * @return {JSX.Element} Panel.
 */
export default function ProImageFilterSearch() {
	return (
		<ProPanel
			title={ __( 'Image Filter & Search', 'easy-lightbox-wp' ) }
			subtitle={ __( 'Fine-tune the filter bar and search box:', 'easy-lightbox-wp' ) }
			features={ [
				__( 'Filter Item Count', 'easy-lightbox-wp' ),
				__( 'Filter & Search Styling', 'easy-lightbox-wp' ),
			] }
		>
			<ProToggle
				feature={ FEATURE.GALLERY_CATEGORY_FILTER }
				label={ __( 'Category Filter', 'easy-lightbox-wp' ) }
				preview={ <FilterPreview /> }
			/>
			<ProToggle
				feature={ FEATURE.GALLERY_IMAGE_SEARCH }
				label={ __( 'Live Image Search', 'easy-lightbox-wp' ) }
				preview={ <SearchPreview /> }
			/>
		</ProPanel>
	);
}
