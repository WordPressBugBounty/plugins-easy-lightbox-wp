/**
 * New Gallery — a screen of the Add Galleries window, not a window of its own.
 *
 * The photo side is the plugin's own media window, embedded: the same Upload Files
 * pane (core's uploader) and the same Media Library grid, with Shift-click range
 * selection. Gallery Settings sit in the right-hand column like the media window's
 * details — name, layout, then a live preview drawn by the gallery block's own
 * renderer — so the photos keep the window's full height.
 *
 * Nothing here is saved. The finished gallery joins the selection and is created
 * when the selection is added to the album (see AddGalleriesModal).
 *
 * Gallery Layout offers this build's layouts (Justified, Grid, Masonry) as radios,
 * and Pro's (Metro, Thumbnails, Staggered, Perspective, Polaroid, Bento) after them as locks (§26,
 * `galleryProLayouts`): each a `ProLock` button in the group, sharing one upgrade
 * card that names the layout pointed at, focused or clicked. A lock never changes
 * the draft's layout, and carries no `title`: the browser's own tooltip would sit
 * on top of the card saying less.
 */
import { createBlock } from '@wordpress/blocks';
import { Tooltip } from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, caution, close, fullscreen, info } from '@wordpress/icons';
import { LAYOUTS, PRO_LAYOUTS } from '@shaped-gallery/picker';
import { ProPill, useProLock } from '@shaped-gallery/components/pro';
import { FEATURE, isLockedValue } from '@shaped-gallery/components/pro/features';
import { MediaLibraryBrowser, getSource, DEFAULT_SOURCE_ID, mergeSelection } from '@shaped-gallery/media-manager';
import UploadPane from '@shaped-gallery/media-manager/UploadPane';
import GalleryPreview from '../GalleryPreview';
import { layoutOf } from './DetailsPanel';

const BLOCK = 'shaped-gallery/gallery';

/** Names that fit a layout card where the full one does not. */
const SHORT_LABELS = {
	justified: __( 'Justified', 'easy-lightbox-wp' ),
};

/**
 * A complete block's attributes for the draft (every default included), the shape
 * the gallery block's canvas receives, so the preview is what visitors will get.
 *
 * @param {Object} draft `{ layout, items }`.
 * @return {Object} Attributes.
 */
export const draftAttributes = ( draft ) =>
	createBlock( BLOCK, { layout: draft.layout, items: draft.items, clickAction: 'none' } ).attributes;

/**
 * The width the previews lay the gallery out at: a desktop content column. Layouts
 * size themselves from their container (Justified's rows, Staggered's columns,
 * Thumbnails' strip, Perspective's fixed-height stage), so drawn straight into a
 * 288px sidebar they come out as the mobile layout, or cropped. Laid out at this
 * width and scaled down, every layout reads as what a desktop visitor gets.
 */
const STAGE_WIDTH = 1000;

/**
 * The draft drawn at desktop width, scaled to the width of its box.
 *
 * The same approach as the Ready Patterns preview (PreviewDrawer): a transform
 * scales the drawing, not its layout, so the renderer measures the full stage width.
 * The box takes the scaled height; past `maxHeight` it clips, with a fade that says
 * there is more.
 *
 * @param {Object} props
 * @param {Object} props.draft       `{ layout, items }`.
 * @param {number} [props.maxHeight] Height cap for the box, in px (0: none).
 * @return {JSX.Element} Preview.
 */
function ScaledPreview( { draft, maxHeight = 0 } ) {
	const boxRef = useRef( null );
	const stageRef = useRef( null );
	const [ size, setSize ] = useState( { box: 0, stage: 0 } );

	useEffect( () => {
		const box = boxRef.current;
		const stage = stageRef.current;
		const view = box?.ownerDocument?.defaultView;
		if ( ! box || ! stage || ! view?.ResizeObserver ) {
			return undefined;
		}
		// Content boxes: the box's own width, the stage's untransformed height.
		const observer = new view.ResizeObserver( () =>
			setSize( { box: box.clientWidth, stage: stage.offsetHeight } )
		);
		observer.observe( box );
		observer.observe( stage );
		return () => observer.disconnect();
	}, [] );

	const scale = size.box ? Math.min( 1, size.box / STAGE_WIDTH ) : 0;
	const height = Math.round( size.stage * scale );
	const clipped = maxHeight > 0 && height > maxHeight;

	return (
		<div
			ref={ boxRef }
			className={ `sp-shaped-album-scaled${ clipped ? ' is-more' : '' }` }
			style={ { height: scale ? Math.min( height, clipped ? maxHeight : height ) : undefined } }
		>
			<div
				ref={ stageRef }
				className="sp-shaped-album-scaled__stage"
				style={ { width: STAGE_WIDTH, transform: scale ? `scale(${ scale })` : undefined, visibility: scale ? undefined : 'hidden' } }
			>
				<GalleryPreview attributes={ draftAttributes( draft ) } />
			</div>
		</div>
	);
}

/**
 * The photo side: Upload Files / Media Library.
 *
 * @param {Object}   props
 * @param {Object}   props.draft     `{ items }`.
 * @param {Function} props.onItems   `( items ) => void`.
 * @param {string}   props.tab       'upload' | 'library'.
 * @param {Function} props.onTab     Switch tab.
 * @param {*}        props.anchorId  Shift-click anchor.
 * @param {Function} props.onAnchor  Set the anchor.
 * @param {boolean}  props.photosErr Show "pick at least one photo".
 * @return {JSX.Element} Main column.
 */
export function NewGalleryMain( { draft, onItems, tab, onTab, anchorId, onAnchor, photosErr } ) {
	/*
	 * The tile last clicked. New Gallery has no details panel to show it in, but the
	 * grid draws it as the media window does: picks in grey, the active one in the
	 * brand colour (`MediaCard`). With none ever active, the click a tile answers
	 * with that outline everywhere else drew nothing here.
	 */
	const [ activeId, setActiveId ] = useState( null );
	const tabs = [
		{ id: 'upload', label: __( 'Upload Files', 'easy-lightbox-wp' ) },
		{ id: 'library', label: __( 'Media Library', 'easy-lightbox-wp' ) },
	];
	const error = photosErr && (
		<span className="sp-shaped-album-ferr" id="sp-shaped-album-photos-err">
			<Icon icon={ caution } size={ 16 } />
			{ __( 'Pick at least one photo.', 'easy-lightbox-wp' ) }
		</span>
	);

	return (
		<div className="sp-shaped-album-new">
			<div className="sp-shaped-gallery-media-modal__tabs" role="tablist" aria-label={ __( 'Photo source', 'easy-lightbox-wp' ) }>
				{ tabs.map( ( entry ) => (
					<button
						key={ entry.id }
						type="button"
						role="tab"
						aria-selected={ tab === entry.id }
						className={ `sp-shaped-gallery-tab${ tab === entry.id ? ' is-active' : '' }` }
						onClick={ () => onTab( entry.id ) }
					>
						{ entry.label }
					</button>
				) ) }
			</div>

			{ 'upload' === tab ? (
				<div className="sp-shaped-album-new__pane" role="tabpanel">
					<UploadPane
						onUploaded={ ( item ) => onItems( mergeSelection( draft.items, [ item ] ) ) }
						onComplete={ ( uploaded ) => {
							// The finished batch is already selected; show it in the library.
							const last = uploaded[ uploaded.length - 1 ];
							if ( last ) {
								onAnchor( last.id );
								onTab( 'library' );
							}
						} }
					/>
					{ error }
				</div>
			) : (
				<div className={ `sp-shaped-album-new__pane${ photosErr ? ' is-invalid' : '' }` } role="tabpanel">
					<div className="sp-shaped-album-new__label">
						<span>
							{ __( 'Photos', 'easy-lightbox-wp' ) }
							<span className="sp-shaped-album-req" aria-hidden="true">*</span>
							<span className="sp-shaped-album-new__tip">{ __( '· Shift-click selects a range', 'easy-lightbox-wp' ) }</span>
						</span>
						{ error }
					</div>
					<MediaLibraryBrowser
						source={ getSource( DEFAULT_SOURCE_ID ) }
						month=""
						search=""
						selected={ draft.items }
						anchorId={ anchorId }
						onSelectionChange={ ( items, anchor ) => {
							onItems( items );
							onAnchor( anchor );
						} }
						activeId={ activeId }
						onActivate={ ( item ) => setActiveId( item.id ) }
					/>
				</div>
			) }
		</div>
	);
}

/**
 * Gallery Settings: name, layout and the live preview.
 *
 * @param {Object}   props
 * @param {Object}   props.draft     `{ name, layout, items }`.
 * @param {Function} props.onChange  `( patch ) => void`.
 * @param {boolean}  props.nameErr   Show "Required".
 * @param {Object}   props.nameRef   Ref for the name field, focused when it is missing.
 * @param {Function} props.onPreview Open the large preview.
 * @return {JSX.Element} Sidebar.
 */
export function NewGallerySettings( { draft, onChange, nameErr, nameRef, onPreview } ) {
	const count = draft.items.length;
	// State, not a ref: the card's Popover needs a render once the list exists.
	const [ layoutList, setLayoutList ] = useState( null );
	const { lockProps, note } = useProLock( FEATURE.GALLERY_PRO_LAYOUTS, { anchor: layoutList } );
	const locked = PRO_LAYOUTS.filter( ( layout ) => isLockedValue( FEATURE.GALLERY_PRO_LAYOUTS, layout.id ) );

	return (
		<aside className="sp-shaped-album-details sp-shaped-album-new__side" aria-labelledby="sp-shaped-album-settings-h">
			<h2 className="sp-shaped-album-details__h" id="sp-shaped-album-settings-h">
				{ __( 'Gallery Settings', 'easy-lightbox-wp' ) }
			</h2>

			<div className="sp-shaped-album-field">
				<div className="sp-shaped-album-field__hd">
					<label className="sp-shaped-album-field__lbl" htmlFor="sp-shaped-album-new-name">
						{ __( 'Name', 'easy-lightbox-wp' ) }
						<span className="sp-shaped-album-req" aria-hidden="true">*</span>
					</label>
					{ nameErr && (
						<span className="sp-shaped-album-field__err" id="sp-shaped-album-new-name-err">
							{ __( 'Required', 'easy-lightbox-wp' ) }
						</span>
					) }
				</div>
				<input
					ref={ nameRef }
					id="sp-shaped-album-new-name"
					className={ `sp-shaped-album-input${ nameErr ? ' is-invalid' : '' }` }
					value={ draft.name }
					placeholder={ __( 'e.g. Coastal Mornings', 'easy-lightbox-wp' ) }
					autoComplete="off"
					aria-required="true"
					aria-invalid={ nameErr || undefined }
					aria-describedby={ nameErr ? 'sp-shaped-album-new-name-err' : undefined }
					onChange={ ( event ) => onChange( { name: event.target.value } ) }
				/>
			</div>

			<div className="sp-shaped-album-field" role="radiogroup" aria-labelledby="sp-shaped-album-new-layout">
				{ /* The info button belongs to the label it explains: beside it, not
				   pushed to the far edge where Name keeps its "Required". */ }
				<div className="sp-shaped-album-field__hd is-start">
					<span className="sp-shaped-album-field__lbl" id="sp-shaped-album-new-layout">
						{ __( 'Gallery Layout', 'easy-lightbox-wp' ) }
					</span>
					<Tooltip text={ __( 'How photos look when a visitor opens this gallery.', 'easy-lightbox-wp' ) }>
						<button type="button" className="sp-shaped-album-info" aria-label={ __( 'About gallery layout', 'easy-lightbox-wp' ) }>
							<Icon icon={ info } size={ 16 } />
						</button>
					</Tooltip>
				</div>
				<div className="sp-shaped-album-lpick" ref={ setLayoutList }>
					{ LAYOUTS.map( ( layout ) => (
						<label
							key={ layout.id }
							className="sp-shaped-album-lpick__o"
							htmlFor={ `sp-shaped-album-new-layout-${ layout.id }` }
							title={ layout.label }
						>
							<input
								id={ `sp-shaped-album-new-layout-${ layout.id }` }
								className="sp-shaped-album-lpick__in"
								type="radio"
								name="sp-shaped-album-new-layout"
								value={ layout.id }
								checked={ draft.layout === layout.id }
								aria-label={ layout.label }
								onChange={ () => onChange( { layout: layout.id } ) }
							/>
							<span>
								<span className="sp-shaped-album-lpick__i" aria-hidden="true">{ layout.icon }</span>
								<em>{ SHORT_LABELS[ layout.id ] || layout.label }</em>
							</span>
						</label>
					) ) }
					{ locked.map( ( layout ) => (
						<button
							key={ layout.id }
							{ ...lockProps( layout.id, layout.label ) }
							className="sp-shaped-album-lpick__o is-pro-lock"
						>
							<span>
								<span className="sp-shaped-album-lpick__i" aria-hidden="true">{ layout.icon }</span>
								<em>{ layout.label }</em>
							</span>
							<ProPill />
						</button>
					) ) }
				</div>
				{ note }
			</div>

			<figure className="sp-shaped-album-lpv" aria-label={ layoutOf( draft.layout )?.label }>
				{ count ? (
					<ScaledPreview draft={ draft } maxHeight={ 240 } />
				) : (
					<div className="sp-shaped-album-lpv__empty" aria-hidden="true">
						{ layoutOf( draft.layout )?.icon }
					</div>
				) }
				<figcaption>
					<span>
						{ count
							? sprintf(
								/* translators: %d: number of photos picked. */
								_n( 'Desktop · %d photo', 'Desktop · %d photos', count, 'easy-lightbox-wp' ),
								count
							)
							: __( 'Pick photos to preview', 'easy-lightbox-wp' ) }
					</span>
					<button
						type="button"
						className="sp-shaped-album-lpv__x"
						aria-label={ __( 'Open a large preview', 'easy-lightbox-wp' ) }
						disabled={ ! count }
						onClick={ onPreview }
					>
						<Icon icon={ fullscreen } size={ 18 } />
					</button>
				</figcaption>
			</figure>
		</aside>
	);
}

/**
 * The large preview: the draft at desktop width, over the window.
 *
 * @param {Object}   props
 * @param {Object}   props.draft   `{ name, layout, items }`.
 * @param {Function} props.onClose Close.
 * @return {JSX.Element} Preview.
 */
export function LargePreview( { draft, onClose } ) {
	return (
		<div className="sp-shaped-album-pvx" role="dialog" aria-modal="true" aria-labelledby="sp-shaped-album-pvx-t">
			<div className="sp-shaped-album-pvx__card">
				<div className="sp-shaped-album-pvx__hd">
					<div>
						<b id="sp-shaped-album-pvx-t">{ draft.name.trim() || __( 'New gallery', 'easy-lightbox-wp' ) }</b>
						<span>
							{ sprintf(
								/* translators: 1: layout name, 2: number of photos. */
								_n(
									'%1$s · %2$d photo · as visitors see it on a desktop',
									'%1$s · %2$d photos · as visitors see it on a desktop',
									draft.items.length,
									'easy-lightbox-wp'
								),
								layoutOf( draft.layout )?.label || draft.layout,
								draft.items.length
							) }
						</span>
					</div>
					{ /* eslint-disable-next-line jsx-a11y/no-autofocus -- The preview is a dialog; its close button is the one thing to do in it. */ }
					<button type="button" className="sp-shaped-gallery-media-modal__close" autoFocus aria-label={ __( 'Close preview', 'easy-lightbox-wp' ) } onClick={ onClose }>
						<Icon icon={ close } size={ 24 } />
					</button>
				</div>
				<div className="sp-shaped-album-pvx__bd">
					<ScaledPreview draft={ draft } />
				</div>
			</div>
		</div>
	);
}
