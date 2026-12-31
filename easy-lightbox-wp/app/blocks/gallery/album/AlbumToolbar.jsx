/**
 * The album's own block-toolbar tools: Change Layout, Add Galleries and Edit Album.
 *
 * One component for every place an album is edited — its own saved post (AlbumEdit)
 * and a page that places it (ReferenceEdit) — so the two offer the same tools in the
 * same order and can't drift. Each caller passes where its writes go: the block's
 * own attributes, or the saved album's.
 *
 * Change Layout and Edit Album need covers to act on, so an empty album offers Add
 * Galleries only, as its placeholder does.
 *
 * Change Layout offers Grid and Masonry, and Pro's album layouts (Carousel, Metro,
 * Justified, Staggered) as locks (§26, `albumProLayouts`) — the
 * same picker the Layout Settings panel's "Change Layout" link opens
 * (`albumLayoutPicker()`).
 */
import { BlockControls } from '@wordpress/block-editor';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { layout as layoutIcon, plus } from '@wordpress/icons';
import { EditGalleryIcon } from '@shaped-gallery/icons';
import ChangeLayoutPopover from '../ChangeLayoutPopover';
import { albumLayoutPicker } from './layoutPicker';

/**
 * @param {Object}   props
 * @param {string}   props.layout          The album's layout.
 * @param {boolean}  props.hasEntries      Whether the album holds any gallery.
 * @param {Function} props.setAttributes   `( patch ) => void`, for the album's attributes.
 * @param {Function} props.openAdd         Open Add Galleries.
 * @param {Function} props.openEdit        Open Edit Album.
 * @param {?Object}  [props.layoutPopover] The Change Layout panel the sidebar's link
 *                                         opens too (`useLayoutPopover()`).
 * @return {JSX.Element} Toolbar group.
 */
export default function AlbumToolbar( { layout, hasEntries, setAttributes, openAdd, openEdit, layoutPopover = null } ) {
	return (
		<BlockControls group="other">
			<ToolbarGroup>
				{ hasEntries && (
					<ChangeLayoutPopover { ...albumLayoutPicker( layout, setAttributes ) } shared={ layoutPopover }>
						{ ( { isOpen, toggleRef, toggleClassName, onToggle } ) => (
							<ToolbarButton
								ref={ toggleRef }
								className={ `sp-shaped-gallery-toolbar-action ${ toggleClassName }` }
								icon={ layoutIcon }
								text={ __( 'Change Layout', 'easy-lightbox-wp' ) }
								aria-expanded={ isOpen }
								onClick={ onToggle }
							/>
						) }
					</ChangeLayoutPopover>
				) }
				<ToolbarButton
					className="sp-shaped-gallery-toolbar-action"
					icon={ plus }
					text={ __( 'Add Galleries', 'easy-lightbox-wp' ) }
					onClick={ openAdd }
				/>
				{ hasEntries && (
					<ToolbarButton
						className="sp-shaped-gallery-toolbar-action"
						icon={ EditGalleryIcon }
						text={ __( 'Edit Album', 'easy-lightbox-wp' ) }
						onClick={ openEdit }
					/>
				) }
			</ToolbarGroup>
		</BlockControls>
	);
}
