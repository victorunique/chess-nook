# Chess Nook | Asset manifest

Keep the extracted directory intact. The artboards, gallery and preview use relative links. Only the product assets needed at runtime belong in the future application bundle.

| Path | Contents | Use |
| --- | --- | --- |
| [assets/brand/mark.svg](assets/brand/mark.svg) | 64-unit arched knight with a gold sparkle | Logo and favicon candidate. Pair with the text Chess Nook in Fraunces Bold. |
| [assets/art/window-seat.png](assets/art/window-seat.png) | 1536 × 1024 generated illustration master | Editable frames reference this file. Keep for design work. |
| [assets/art/window-seat.webp](assets/art/window-seat.webp) | 1536 × 1024 web encoding | Decorative responsive welcome picture. Empty alt text when paired with the heading. |
| [assets/pieces/](assets/pieces/) | 12 SVGs, 64-unit viewBox | Six silhouettes in two colours, named by colour and piece. Use ordinary image elements with empty alt text inside labelled squares. Never rasterise the board as one interactive image. |
| [assets/icons/](assets/icons/) | 21 line icons, 24-unit viewBox | Inline SVG uses currentColor. Set decorative icons to aria-hidden. Label every standalone button. |
| [assets/fonts/](assets/fonts/) | Three WOFF2 faces and two SIL notices | Fraunces 700 and Nunito 400/700. Fonts remain local. |
| [design/fonts/](design/fonts/) | Corresponding original TTFs and notices | Optional design-tool fonts. Unnecessary for viewing PNGs or the HTML preview. |
| [design/tokens.json](design/tokens.json) and [design/tokens.css](design/tokens.css) | Named colour roles, spacing, radii, type, motion and dimensions | Framework-independent values and CSS variables. Additional interaction styles appear in the preview stylesheet. |
| [design/colours.gpl](design/colours.gpl) | Text palette with 19 base colours | GIMP palette file format. This filename extension refers to the colour format. |
| [design/contrast.csv](design/contrast.csv) | Calculated colour pairs, including deliberately low-contrast pairs | Numeric comparison for design review. Read alongside §3 of the specification. |
| [design/frames/](design/frames/) | 21 editable SVG layout studies | Open in a vector editor that supports linked images and live text. Keep the two-level relative path to the PNG, or embed the linked art when moving files. Some browser file policies suppress linked images in SVGs. Use the complete PNG for visual comparison. |
| [screens/](screens/) | 21 rendered PNGs | Stable review images exported from the layout studies. These are design renders, not browser screenshots. |
| [preview/](preview/) | Local HTML, CSS and JavaScript | Scripted, non-persistent examples. Do not copy sample rules, inline palette swatches or example navigation into production. |

## Attribution and provenance

The fox and rabbit illustration was generated for this design. Its illustrated chessboard is scenery. The product mark, chess silhouettes, controls, artboards and example layouts were drawn for this handover. Review the final brand and asset rights before public distribution. No material from competitors is bundled.

Fraunces is by the Fraunces Project Authors and Nunito is by the Nunito Project Authors. See [Fraunces OFL](assets/fonts/fraunces-OFL.txt) and [Nunito OFL](assets/fonts/nunito-OFL.txt). Preserve the relevant notices when distributing these fonts. The preview uses local webfont encodings of the supplied font files. No audio, chess library, Stockfish code or third-party game engine is distributed here. Future application dependencies require the separate notices specified by the TDD.

## Editing order

1. Edit named values in JSON and mirror them in CSS, the preview's palette data and affected design frames.
2. Keep the dark contour on ivory pieces and the light contour on dark pieces. Validate at 32, 38, 46.75 and 90 px square sizes on both fills.
3. Review the vector and PNG pair after each export. Keep the original frame dimensions and relative image links.
4. Recalculate affected contrast pairs and re-check the full set of overlays. Run accessibility and browser tests against the implemented application.
