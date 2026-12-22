# M238 review layout

`m238-review-template.pptx` preserves the slide geometry, themes, editable chart and table styles from the M238 reference deck provided for this dashboard. Report cells, employee names and amounts, issue/support content, speaker notes, metadata and the embedded chart workbook have been cleared or replaced with neutral placeholders. Do not replace this file with an unsanitized report in this public repository.

`lib/m238-template-presentation.ts` fills all report content and chart workbook cells. The browser uses a build-time copy of this sanitized template and an authenticated, uncached report response; the Worker no longer needs to open the project filesystem or zip the presentation for the dashboard UI. The template must retain its 11 slides and table order; the API supplies canonical M238 sales for the selected periods. The complete weekly export remains separate.

The export finalizer normalizes slide geometry and typography to standard widescreen (13⅓ × 7½ in), replaces document properties with valid typed values, and removes incompatible legacy chart extensions. Blank table cells use nonbreaking spaces to preserve fitted line heights in Office readers.
