/**
 * The top of a placement's Settings sidebar — the saved post it shows.
 *
 * Takes GalleryInfo's place under core's block card (Inspector's `info`), with the
 * same docs link and shortcode, plus — where the page borrows the post rather than
 * owns it (`home.js`) — the ways to the post itself: Edit Original, and for an
 * album, Replace Album and Make a Copy, the way to change it on this page only
 * (`CopyChoice`). An album this page owns (made here, or copied here) has none:
 * it is the original, edited right here.
 *
 * One row, not a button each: Edit Original, the action a borrowed album is opened
 * for, and a "More album actions" menu (⋮) holding Make a Copy for This Page and
 * Replace Album…. Three full-width buttons in one weight made a column the sidebar
 * had to scroll past for actions rarely taken there — the toolbar's tools ask the
 * copy question when a change is made — and gave the rarest, Replace Album, the
 * same weight as the commonest.
 *
 * Each item is an icon and a verb on one line, as in core's menus. A grey line
 * under each title read as headings with captions, not as things to click, and
 * mostly repeated the title; the one fact that matters — this page only — is in
 * Make a Copy's label. The icons are the plugin's line set, as the shortcode's copy
 * icon above them is: Duplicate (the dashboard's, the same act) and Swap. Not the
 * shortcode's own icon, which copies text a few pixels away.
 *
 * No paragraphs explaining any of it: they sat between the block card and the
 * settings panels, pushing the panels down on every placement, and the question a
 * change asks (`CopyChoice`) says where the change goes when it matters.
 *
 * Nor the album's name: a field set once took the space under the block card that
 * the settings need. It is the first field of Album Settings (`panels/AlbumSettings`).
 */
import { Button, Dropdown, MenuGroup, MenuItem, NavigableMenu } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import { ShortcodeField } from '@shaped-gallery/components';
import { DuplicateIcon, SwapIcon } from '@shaped-gallery/icons';
import { payload, shortcodeFor } from '../panels/GalleryInfo';
import { AlbumList } from './AlbumPicker';

/**
 * The ⋮ menu: Make a Copy for This Page and Replace Album…. Replace Album… lists the
 * albums in the same popover, in place of the menu, so the list opens where the
 * menu was.
 *
 * @param {Object}    props
 * @param {number}    props.postId  The album shown here (not offered again).
 * @param {?Function} props.onCopy  Make a copy for this page, or null.
 * @param {boolean}   props.copying The copy is being made.
 * @param {?Function} props.onPlace `( id ) => void`: show another album here, or null.
 * @return {JSX.Element} Menu.
 */
function MoreActions( { postId, onCopy, copying, onPlace } ) {
	// 'menu', or 'replace' once Replace Album… is chosen; every opening starts on the menu.
	const [ view, setView ] = useState( 'menu' );
	const label = __( 'More album actions', 'easy-lightbox-wp' );

	return (
		<Dropdown
			className="sp-shaped-album-refinfo__more"
			popoverProps={ { placement: 'bottom-end' } }
			onToggle={ ( willOpen ) => willOpen && setView( 'menu' ) }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					variant="secondary"
					size="compact"
					icon={ moreVertical }
					label={ label }
					aria-haspopup="true"
					aria-expanded={ isOpen }
					// A copy being made shows here, where it was asked for.
					isBusy={ copying }
					onClick={ onToggle }
				/>
			) }
			renderContent={ ( { onClose } ) =>
				'replace' === view ? (
					<AlbumList
						exclude={ postId }
						focusOnMount
						onSelect={ ( id ) => {
							onClose();
							onPlace( id );
						} }
					/>
				) : (
					<NavigableMenu
						role="menu"
						aria-label={ label }
						// Core's own menu class: its items' layout (a title, the line under it,
						// left-aligned) is scoped to it.
						className="components-dropdown-menu__menu sp-shaped-album-refinfo__menu"
					>
						<MenuGroup>
							{ onCopy && (
								<MenuItem
									icon={ <DuplicateIcon /> }
									iconPosition="left"
									iconSize={ 18 }
									disabled={ copying }
									accessibleWhenDisabled
									onClick={ () => {
										onClose();
										onCopy();
									} }
								>
									{ __( 'Make a Copy for This Page', 'easy-lightbox-wp' ) }
								</MenuItem>
							) }
							{ onPlace && (
								<MenuItem icon={ <SwapIcon /> } iconPosition="left" iconSize={ 18 } onClick={ () => setView( 'replace' ) }>
									{ __( 'Replace Album…', 'easy-lightbox-wp' ) }
								</MenuItem>
							) }
						</MenuGroup>
					</NavigableMenu>
				)
			}
		/>
	);
}

/**
 * @param {Object}    props
 * @param {number}    props.postId    The saved gallery or album's post id.
 * @param {boolean}   props.album     Whether that post is an album.
 * @param {?Function} [props.onOpen]  Open the post in its own editor. Omitted: no button.
 * @param {?Function} [props.onCopy]  Make a copy of the album for this page. Omitted: no button.
 * @param {boolean}   [props.copying] The copy is being made.
 * @param {?Function} [props.onPlace] `( id ) => void`: show another album here.
 * @return {JSX.Element} Section.
 */
export default function ReferenceInfo( { postId, album, onOpen = null, onCopy = null, copying = false, onPlace = null } ) {
	const { docsUrl } = payload();

	return (
		<div className="sp-shaped-gallery-info sp-shaped-album-refinfo">
			{ docsUrl && (
				<a className="sp-shaped-gallery-info__docs" href={ docsUrl } target="_blank" rel="noreferrer noopener">
					{ __( 'Documentation', 'easy-lightbox-wp' ) }
				</a>
			) }

			<ShortcodeField
				className="sp-shaped-album-refinfo__shortcode"
				value={ shortcodeFor( postId ) }
				label={ album
					? sprintf(
						/* translators: %d: album id. */
						__( 'Shortcode for album %d', 'easy-lightbox-wp' ),
						postId
					)
					: sprintf(
						/* translators: %d: gallery id. */
						__( 'Shortcode for gallery %d', 'easy-lightbox-wp' ),
						postId
					) }
				copyLabel={ __( 'Copy shortcode', 'easy-lightbox-wp' ) }
				copiedLabel={ __( 'Copied', 'easy-lightbox-wp' ) }
			/>

			{ ( onOpen || onCopy || onPlace ) && (
				<div className="sp-shaped-album-refinfo__actions">
					{ onOpen && (
						<Button className="sp-shaped-album-refinfo__open" variant="secondary" size="compact" onClick={ onOpen }>
							{ __( 'Edit Original', 'easy-lightbox-wp' ) }
						</Button>
					) }
					{ ( onCopy || onPlace ) && <MoreActions postId={ postId } onCopy={ onCopy } copying={ copying } onPlace={ onPlace } /> }
				</div>
			) }
		</div>
	);
}
