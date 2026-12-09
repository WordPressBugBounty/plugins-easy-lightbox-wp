/**
 * Album Settings — what an album's covers show (§26).
 *
 * ShapedGallery Pro's panel. Two switches over attributes the renderer already
 * reads: the photo count is the Content block's secondary line (`content.imageMeta`)
 * and the description is its description element (`content.imageDescription`, which
 * shows the album's text for the gallery, else the gallery's own).
 *
 * The third, Stacked covers (`album.stacked`), is a Pro feature
 * (`albumStackedCovers`): drawn where Pro's switch is, as a `ProLock` styled like
 * the switch it stands for — off, a PRO pill, the map's upgrade card on hover,
 * focus or click — and never written. A Pro album's stored `stacked: true` is kept as it is and drawn
 * flat, by the server and the canvas alike.
 *
 * On a placement, the album's name comes first. It is what a visitor reads on the
 * way back from one of its galleries ("Back to Summer album"), and a placement has
 * no other place to change it. It sat at the top of the sidebar, between the block
 * card and the panels, where a field set once took the space the settings need;
 * here it sits with the album's other settings, as in Pro. The album's own editor
 * has core's title for it, so there `name` is omitted and no field shows.
 */
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { ChildPanelBody, InputControl, Toggle } from '@shaped-gallery/components';
import { ProLock } from '@shaped-gallery/components/pro';
import { FEATURE, isLocked } from '@shaped-gallery/components/pro/features';

/**
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes setAttributes.
 * @param {?Object}  [props.name]        The album's name, on a placement:
 *                                       `{ value, onChange }`. Omitted: no field.
 * @return {JSX.Element} Panel.
 */
export default function AlbumSettings( { attributes, setAttributes, name = null } ) {
	const content = attributes.content || {};
	const album = attributes.album || {};

	const setContent = ( patch ) => setAttributes( { content: { ...content, ...patch } } );

	return (
		<ChildPanelBody title={ __( 'Album Settings', 'easy-lightbox-wp' ) } initialOpen={ false }>
			{ name && (
				<InputControl
					label={ __( 'Album name', 'easy-lightbox-wp' ) }
					// A post title is stored with its entities ("Nature &amp; Wildlife"),
					// as core's own title field holds it; shown as it reads.
					value={ decodeEntities( name.value || '' ) }
					placeholder={ __( 'Untitled Album', 'easy-lightbox-wp' ) }
					help={ __( 'Visitors see it in the link back to the album.', 'easy-lightbox-wp' ) }
					onChange={ ( value ) => name.onChange( value ?? '' ) }
				/>
			) }
			<Toggle
				label={ __( 'Show photo count', 'easy-lightbox-wp' ) }
				checked={ !! content.imageMeta }
				onChange={ ( value ) => setContent( { imageMeta: value } ) }
			/>
			<Toggle
				label={ __( 'Show description', 'easy-lightbox-wp' ) }
				checked={ !! content.imageDescription }
				onChange={ ( value ) => setContent( { imageDescription: value, imageDescriptionSource: 'description' } ) }
			/>
			{ isLocked( FEATURE.ALBUM_STACKED_COVERS ) ? (
				<div className="sp-shaped-album-settings-lock">
					<ProLock feature={ FEATURE.ALBUM_STACKED_COVERS } className="sp-shaped-album-settings-lock__row">
						<span className="sp-shaped-album-settings-lock__label">{ __( 'Stacked covers', 'easy-lightbox-wp' ) }</span>
						<span className="sp-shaped-album-settings-lock__switch" aria-hidden="true" />
					</ProLock>
				</div>
			) : (
				<Toggle
					label={ __( 'Stacked covers', 'easy-lightbox-wp' ) }
					checked={ !! album.stacked }
					onChange={ ( value ) => setAttributes( { album: { ...album, stacked: value } } ) }
				/>
			) }
		</ChildPanelBody>
	);
}
