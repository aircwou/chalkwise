# Faculty Reading Room

The professor should be able to read a finding, locate its evidence, and decide what to change in a single pass. Use a warm paper canvas, ruled sections, and one visually primary action per task.

## Palette and type

| Role | Color |
|---|---|
| Paper / input surface | #F8F6F0 / #FFFFFF |
| Ink / secondary text | #252923 / #51594F |
| Forest / pressed forest / wash | #285344 / #193D31 / #EAF0EA |
| Ochre / review tint | #805B20 / #F5EDDA |
| Blocking / blocking tint | #823F3C / #F8EBE8 |
| Divider / control boundary | #CECEC4 / #74796F |

Use Source Serif 4 for document and section headings, Source Sans 3 for prose, metadata, and controls. Use 0.875, 1, 1.4 and 2.25rem for captions, body, section and page titles. Body leading is 1.6 and reading columns target 68 characters.

## Space and controls

Use multiples of 0.25rem. Use 1 unit within labels, 2 between controls, 4 inside sections, 6 between related sections and 8 between major regions. Use 0.375rem control corners and 0.625rem panel corners. Prefer rules between sections. Reserve the paper shadow for raised surfaces.

Primary buttons use white on forest. Secondary buttons use forest on white. Hover darkens the primary fill or tints the secondary surface. Disabled controls use muted text on wash. Give keyboard focus a visible offset ochre ring and controls at least 44px on each axis. Keep labels above text fields, textareas and selects in every state. Use current-color line icons, hide decorative icons from assistive technology and label meaningful standalone icons.

## Findings

Align every row to the same 8rem status column on wide screens. At narrow widths stack the written status above its finding. Use **Blocking error** for an approval blocker, **Faculty review** for a judgment call, **Suggestion** for an optional edit and **Not checked** for unavailable evidence. Use blocking, ochre, forest and muted ink respectively. Color supplements the written status. Put the exact quotation and Show source together, then a labeled suggested fix and the available decisions. Keep actions subordinate to evidence.

## Text contrast

WCAG relative luminance ratios for every distinct palette pair. Bold values fall below 4.5 and must be excluded from text pairings. Identical colors give 1.00. Legacy role aliases inherit their target ratio. Line and edge are for rules and boundaries.

| |paper|card|ink|muted|forest|forest-dark|wash|ochre|ochre-soft|bad|bad-soft|line|edge|
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|paper||||||||||||||
|card|**1.08**|||||||||||||
|ink|13.68|14.79||||||||||||
|muted|6.72|7.26|**2.04**|||||||||||
|forest|8.06|8.71|**1.70**|**1.20**||||||||||
|forest-dark|11.08|11.98|**1.23**|**1.65**|**1.38**|||||||||
|wash|**1.07**|**1.16**|12.78|6.28|7.53|10.35||||||||
|ochre|5.66|6.11|**2.42**|**1.19**|**1.42**|**1.96**|5.28|||||||
|ochre-soft|**1.08**|**1.17**|12.68|6.23|7.47|10.27|**1.01**|5.24||||||
|bad|7.13|7.71|**1.92**|**1.06**|**1.13**|**1.55**|6.66|**1.26**|6.61|||||
|bad-soft|**1.08**|**1.16**|12.70|6.24|7.48|10.29|**1.01**|5.25|**1.00**|6.62||||
|line|**1.47**|**1.58**|9.33|4.58|5.50|7.56|**1.37**|**3.86**|**1.36**|4.86|**1.36**|||
|edge|**4.13**|**4.46**|**3.31**|**1.63**|**1.95**|**2.68**|**3.86**|**1.37**|**3.83**|**1.73**|**3.83**|**2.81**||

## Workspace layouts

Use ruled lists for documents, metadata with explicit labels, and native disclosures for maintenance. Place a section heading above related fields. Use a bounded reading sheet for documents and a separate toolbar for their controls. For consequential actions use a labeled section with a written consequence and a blocking-color rule. Quiet actions use underlined forest text on paper or white and the standard touch target. Use the keyboard reading order for the visual order.
