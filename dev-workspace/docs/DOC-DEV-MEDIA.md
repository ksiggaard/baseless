---
id: DOC-DEV-MEDIA
title: "Media: images, audio and video"
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:photo_library"
icon_color: pink
order: 1
section: SEC-DEV-GALLERY
summary: Image blocks with widths, crops and captions, audio and video blocks.
tags: [dev, media]
---
# Media: images, audio and video

Images are stored content-addressed under `assets/`. Image blocks support widths, crops, a fill mode and captions.

![Sunset](assets/43/43794f7f5963734f0447e0d428fdfd2880aea99630f30c050f3474402c782e74.png){width=480}
<!-- baseless-caption: Full-size image block -->

![Sunset filled](assets/43/43794f7f5963734f0447e0d428fdfd2880aea99630f30c050f3474402c782e74.png){fill=container}
<!-- baseless-caption: Fill-container image -->

![Meadow cropped](assets/c9/c9d19946e77b68f9fa744645d70acddbb65c9c501fcb2a63ba830930e9fdfbfb.png){width=240 crop=0.1,0.1,0.1,0.1}
<!-- baseless-caption: Cropped image -->

![Diagram](assets/81/816a1e18cd7de05039fcb8bde7cb734d3b8ac8c8deca80ab49d1e83efd915cc3.png){width=360}

## Audio

[audio](assets/75/752f441ba5165ba94e5016fc7ce3223ae3df4673f1f17e957db963fd417e1c04.wav)

## Video

[video](assets/fa/faf5cae44c33f1d6355975c38b8acedf7e63fa131379eb7cfc4c37870fbbf1d4.webm)

## Files

Files & media properties bind assets to database rows. See the **Attachments** property on the **Projects** database.
