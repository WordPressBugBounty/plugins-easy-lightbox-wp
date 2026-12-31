/**
 * Album Settings — what an album's covers show, and how they look (§26).
 *
 * ShapedGallery Pro's panel: two tabs, as the gallery's panels have, because an
 * album has no Image & Video or Content panel (`album/kinds.js`).
 *
 * **Settings**, in Pro's order less its Pro rows: Show Photo Count, Show
 * Description, Stacked Covers. The two switches are over attributes the renderer
 * already reads: the photo count is the Content block's secondary line
 * (`content.imageMeta`) and the description is its description element
 * (`content.imageDescription`, which shows the album's text for the gallery, else
 * the gallery's own).
 *
 * Stacked Covers (`albumStackedCovers`, `album.stacked`) is the one Pro setting
 * drawn in place, as the kit's locked switch (`ProToggle`) — greyed, a PRO pill, the
 * map's upgrade card on hover, focus or click — and never written. Its card opens on
 * a moving drawing of the deck (`StackPreview`): this build draws every album flat,
 * so the card is the only place to see what the switch would do.
 *
 * **Style** is Pro's Cover | Content switch over the gallery's own fields, writing
 * the keys the gallery writes, which the album renders through the same
 * contributors:
 *
 * - Cover (`imageVideo.*`, `ImageVideoStyle` and `LayoutRenderer`): Hover
 *   Animations and Animation Duration, then a Normal / Hover switch over Border
 *   Style and Image Border Radius. Hover Animations offers the map's free values,
 *   None and Frame (`albumHoverAnimation`), then Pro's others as disabled options
 *   marked "(Pro)" — seen where the choice is made, but never picked. A native
 *   option can hold no pill or card, so the label carries the mark. A Pro
 *   animation an album stored reads as None, as the server draws it
 *   (`ProFeatures::clamp()`), and is kept until something is picked.
 * - Content (`content.*`, `ContentStyle`): Title Typography and Color, then the
 *   Details pair — the description's typography and colour, which the photo count
 *   takes too — while either line is on (`ContentTextStyleFields`). Pro's content
 *   box (background, border, padding) is not here.
 *
 * The rest of Pro's panel is not drawn as locked rows but listed in one ProNotice
 * card at the foot of the Style tab, under either part, as the gallery's Image &
 * Video panel lists what Pro adds to it: Aspect Ratio, Stack Style, Pro's other
 * hover animations, Image Filter and Image Overlay. A row per lock ran the panel
 * long with controls nobody could use.
 * Every bullet opens its option at work beside the note — the ratios cropping a
 * cover, the four decks (`StackPreview`, the Stacked Covers card's own), the
 * hover animations, the filters and the overlays (`ImageStylePreview`,
 * `HoverPreview`): each is hard to picture from its name.
 *
 * A Pro album's stored values are kept as they are: a ratio renders as Default
 * (`albumAspectRatio`), a Pro animation as None and `stacked: true` flat, by the
 * server and the canvas alike.
 *
 * The album's name is not here, as in Pro. Nothing on the album shows it — visitors
 * read it only on the way back from one of its galleries — so among cover settings
 * its purpose was unclear; it is set in Album Details instead, in Add Galleries
 * while the album is made and in Edit Album after (`AlbumDetails`' `nameField`).
 */
import { useState } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import {
	Border,
	ButtonGroup,
	ChildPanelBody,
	ProNotice,
	SelectField,
	Spacing,
	SPRangeControl,
	TabControls,
	Toggle,
} from '@shaped-gallery/components';
import { HoverPreview, ImageStylePreview, ProToggle } from '@shaped-gallery/components/pro';
import {
	FEATURE,
	availableValues,
	isLocked,
	isLockedValue,
	lockedValues,
} from '@shaped-gallery/components/pro/features';
import { IMAGE_RADIUS_DEFAULT, radiusFor } from '@shaped-gallery/lib/style';
import StackPreview from '../album/StackPreview';
import ContentTextStyleFields from './ContentTextStyleFields';

/**
 * Hover Animation names, Pro's (`MediaStyleFields`), keyed by stored value.
 *
 * @return {Object<string,string>} Labels.
 */
function hoverLabels() {
	return {
		none: __( 'None', 'easy-lightbox-wp' ),
		frame: __( 'Frame', 'easy-lightbox-wp' ),
		zoom: __( 'Zoom', 'easy-lightbox-wp' ),
		lift: __( 'Lift', 'easy-lightbox-wp' ),
		tilt: __( 'Tilt', 'easy-lightbox-wp' ),
		'color-pop': __( 'Color Pop', 'easy-lightbox-wp' ),
	};
}

/**
 * Settings tab — the two switches and Stacked Covers.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @return {JSX.Element} Settings tab body.
 */
function SettingsTab( { attributes, setAttributes } ) {
	const content = attributes.content || {};
	const album = attributes.album || {};

	const setContent = ( patch ) => setAttributes( { content: { ...content, ...patch } } );

	return (
		<>
			<Toggle
				label={ __( 'Show Photo Count', 'easy-lightbox-wp' ) }
				checked={ !! content.imageMeta }
				onChange={ ( value ) => setContent( { imageMeta: value } ) }
			/>
			<Toggle
				label={ __( 'Show Description', 'easy-lightbox-wp' ) }
				checked={ !! content.imageDescription }
				onChange={ ( value ) => setContent( { imageDescription: value, imageDescriptionSource: 'description' } ) }
			/>
			{ isLocked( FEATURE.ALBUM_STACKED_COVERS ) ? (
				<ProToggle
					feature={ FEATURE.ALBUM_STACKED_COVERS }
					label={ __( 'Stacked Covers', 'easy-lightbox-wp' ) }
					preview={ <StackPreview /> }
				/>
			) : (
				<Toggle
					label={ __( 'Stacked Covers', 'easy-lightbox-wp' ) }
					checked={ !! album.stacked }
					onChange={ ( value ) => setAttributes( { album: { ...album, stacked: value } } ) }
				/>
			) }
		</>
	);
}

/**
 * The Cover part — the covers' hover animation and their border.
 *
 * The Normal / Hover state is editor-only local state, as in the gallery's Image &
 * Video panel; the styles it edits persist under `imageVideo.style[state]`.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @return {JSX.Element} Cover fields.
 */
function CoverStyleFields( { attributes, setAttributes } ) {
	const { imageVideo = {} } = attributes;
	const style = imageVideo.style ?? {};
	const [ state, setState ] = useState( 'normal' );
	const stateStyle = style[ state ] ?? {};
	const labels = hoverLabels();

	const update = ( key, value ) => setAttributes( { imageVideo: { ...imageVideo, [ key ]: value } } );

	// Shaped like `setAttributes` for the composite controls, patching the active
	// state's style object instead of a top-level attribute.
	const setStyleAttr = ( patch ) =>
		setAttributes( {
			imageVideo: {
				...imageVideo,
				style: { ...style, [ state ]: { ...stateStyle, ...patch } },
			},
		} );

	// What the page draws: a Pro animation falls back to None (never written back).
	const stored = imageVideo.hoverAnimation ?? 'none';
	const hover = isLockedValue( FEATURE.ALBUM_HOVER_ANIMATION, stored ) ? 'none' : stored;

	// The working choices, then Pro's others, disabled: the select cannot write one.
	const free = availableValues( FEATURE.ALBUM_HOVER_ANIMATION );
	const hoverItems = [
		...free.map( ( value ) => ( { label: labels[ value ] ?? value, value } ) ),
		...lockedValues( FEATURE.ALBUM_HOVER_ANIMATION )
			.filter( ( value ) => ! free.includes( value ) )
			.map( ( value ) => ( {
				label: sprintf(
					/* translators: %s: option name, e.g. "Zoom". */
					__( '%s (Pro)', 'easy-lightbox-wp' ),
					labels[ value ] ?? value
				),
				value,
				disabled: true,
			} ) ),
	];

	return (
		<>
			<SelectField
				label={ __( 'Hover Animations', 'easy-lightbox-wp' ) }
				value={ hover }
				onChange={ ( value ) => update( 'hoverAnimation', value ) }
				items={ hoverItems }
			/>

			{ /* Milliseconds — the control's own 0-2000 range is what
			   GalleryOptions::normalize_image_video() clamps to. */ }
			<SPRangeControl
				label={ __( 'Animation Duration', 'easy-lightbox-wp' ) }
				value={ imageVideo.animationDuration ?? 500 }
				onChange={ ( value ) => update( 'animationDuration', value ) }
				min={ 0 }
				max={ 2000 }
				step={ 50 }
				units={ [ 'ms' ] }
				defaultValue={ 500 }
			/>

			<ButtonGroup
				value={ state }
				onChange={ setState }
				items={ [
					{ value: 'normal', label: __( 'Normal', 'easy-lightbox-wp' ) },
					{ value: 'hover', label: __( 'Hover', 'easy-lightbox-wp' ) },
				] }
			/>

			<Border
				label={ __( 'Border Style', 'easy-lightbox-wp' ) }
				attributes={ { border: stateStyle.border, borderWidth: stateStyle.borderWidth } }
				attributesKey={ { border: 'border', borderWidth: 'borderWidth' } }
				setAttributes={ setStyleAttr }
				defaultColor=""
			/>

			<Spacing
				label={ __( 'Image Border Radius', 'easy-lightbox-wp' ) }
				attributes={ radiusFor( stateStyle.borderRadius, state ) }
				attributesKey="borderRadius"
				setAttributes={ setStyleAttr }
				units={ [ 'px', '%', 'em' ] }
				// Reset goes back to what the page draws: Normal's shipped radius, and for
				// Hover nothing at all, which is "follow Normal".
				defaultValue={
					'normal' === state ? IMAGE_RADIUS_DEFAULT.value : { top: '', right: '', bottom: '', left: '' }
				}
				indicator="radius"
			/>
		</>
	);
}

/**
 * Style tab — the cover's styling or its content's, one at a time, behind Pro's
 * Cover | Content switch, then the Pro notice under both. The part is editor-only
 * state, as Normal | Hover is: nothing is stored, and the tab opens on Cover, the
 * set an album is styled by first.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @return {JSX.Element} Style tab body.
 */
function StyleTab( { attributes, setAttributes } ) {
	const content = attributes.content || {};
	const [ part, setPart ] = useState( 'cover' );

	return (
		<>
			<ButtonGroup
				value={ part }
				onChange={ setPart }
				items={ [
					{ value: 'cover', label: _x( 'Cover', 'album Style tab part', 'easy-lightbox-wp' ) },
					{ value: 'content', label: _x( 'Content', 'album Style tab part', 'easy-lightbox-wp' ) },
				] }
			/>

			{ 'cover' === part ? (
				<CoverStyleFields attributes={ attributes } setAttributes={ setAttributes } />
			) : (
				<ContentTextStyleFields
					attributes={ attributes }
					setAttributes={ setAttributes }
					showSecondary={ !! ( content.imageMeta || content.imageDescription ) }
					secondaryLabels={ {
						typography: __( 'Details Typography', 'easy-lightbox-wp' ),
						color: __( 'Details Color', 'easy-lightbox-wp' ),
					} }
				/>
			) }

			<ProNotice
				showOffer
				features={ [
					{
						label: __( 'Aspect Ratio', 'easy-lightbox-wp' ),
						preview: <ImageStylePreview scene="aspect" />,
					},
					{
						label: __( 'Stack Style', 'easy-lightbox-wp' ),
						preview: <StackPreview />,
					},
					{
						label: __( 'Hover Animations', 'easy-lightbox-wp' ),
						preview: <HoverPreview />,
					},
					{
						label: __( 'Image Filter', 'easy-lightbox-wp' ),
						preview: <ImageStylePreview scene="filter" />,
					},
					{
						label: __( 'Image Overlay', 'easy-lightbox-wp' ),
						preview: <ImageStylePreview scene="overlay" />,
					},
				] }
			/>
		</>
	);
}

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @return {JSX.Element} Panel.
 */
export default function AlbumSettings( { attributes, setAttributes } ) {
	return (
		<ChildPanelBody title={ __( 'Album Settings', 'easy-lightbox-wp' ) } initialOpen={ false }>
			<TabControls
				attributes={ attributes }
				setAttributes={ setAttributes }
				labels={ { general: __( 'Settings', 'easy-lightbox-wp' ) } }
				GeneralTab={ SettingsTab }
				StyleTab={ StyleTab }
			/>
		</ChildPanelBody>
	);
}
