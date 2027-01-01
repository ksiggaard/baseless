---
id: DOC-DEV-SLIDES
title: Slides — every layout
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
cover: "gradient:ocean"
cover_pos: 50
icon: "material:slideshow"
icon_color: blue
order: 1
page_type: slides
section: SEC-DEV-PLAY
slide_theme: duskberth
slide_transition: slide
summary: Every slide layout (20), transitions, backgrounds, notes, steps and a linked quiz.
tags: [dev, slides]
---
## Baseless Slides — every layout

This deck has one slide per layout, then steps, transitions and backgrounds.

---

## Auto layout

Auto picks a layout from the content.

- point one
- point two

```slide
{}
```

---

# Baseless Dev

A generated showcase workspace

```slide
{
  "layout": "title",
  "transition": "slide"
}
```

---

## Section one

What this deck demonstrates

```slide
{
  "layout": "section",
  "transition": "push"
}
```

---

## Content layout

- First point
- Second point
- Third point

A paragraph of supporting copy.

```slide
{
  "layout": "content",
  "transition": "fade"
}
```

---

## Media layout

![Panorama](assets/2e/2ef90d3376b562c292396cbb35855bd790638eec1ece6fdd6d5e3a468e5f3a69.png){width=480}

Caption for the media slide.

```slide
{
  "layout": "media",
  "transition": "zoom"
}
```

---

## Text + media

- Left side text
- Another line

![Portrait](assets/a5/a5656b10806ccd78eff1193bc45896826c422ebf1b1a61a117c85905844d2e4e.png){width=200}

```slide
{
  "layout": "split",
  "transition": "cover"
}
```

---

![Medium](assets/3a/3a8739104d9704f28cb08668548d535a48cc596a7f8b10fcba75079098b7bf74.png){width=320}

## Media + text

Text sits on the right.

```slide
{
  "layout": "media-left",
  "transition": "flip"
}
```

---

## Sidebar left

Main content beside a narrow sidebar.

### Notes

- Sidebar item
- Another

```slide
{
  "layout": "sidebar-left",
  "transition": "blur"
}
```

---

### Notes

- Sidebar item
- Another

## Sidebar right

Main content with a sidebar on the right.

```slide
{
  "layout": "sidebar-right",
  "transition": "rise"
}
```

---

## Two columns

::: columns
::: column
Left column text.
:::
::: column
Right column text.
:::
:::

```slide
{
  "layout": "columns-2",
  "transition": "wipe"
}
```

---

## Three columns

::: columns
::: column
One
:::
::: column
Two
:::
::: column
Three
:::
:::

```slide
{
  "layout": "columns-3",
  "transition": "none"
}
```

---

## Four columns

::: columns
::: column
A
:::
::: column
B
:::
::: column
C
:::
::: column
D
:::
:::

```slide
{
  "layout": "columns-4",
  "transition": "slide"
}
```

---

## Comparison

::: columns
::: column
### Before

- slow
- manual
:::
::: column
### After

- fast
- automatic
:::
:::

```slide
{
  "layout": "comparison",
  "transition": "push"
}
```

---

## Cards layout

- First card
- Second card
- Third card
- Fourth card

```slide
{
  "layout": "cards",
  "transition": "fade"
}
```

---

![One](assets/3a/3a8739104d9704f28cb08668548d535a48cc596a7f8b10fcba75079098b7bf74.png){width=200}

![Two](assets/2e/2ef90d3376b562c292396cbb35855bd790638eec1ece6fdd6d5e3a468e5f3a69.png){width=200}

![Three](assets/a5/a5656b10806ccd78eff1193bc45896826c422ebf1b1a61a117c85905844d2e4e.png){width=200}

![Four](assets/70/7092ca6fbcc8c28b6cc79af52488cead7d4802cedc1ea33e4beaf4183811c2c7.png){width=200}

```slide
{
  "layout": "image-grid",
  "transition": "zoom"
}
```

---

![Full image](assets/2e/2ef90d3376b562c292396cbb35855bd790638eec1ece6fdd6d5e3a468e5f3a69.png){fill=container}

```slide
{
  "layout": "full-image",
  "transition": "cover"
}
```

---

> “The best way to predict the future is to invent it.”

— Alan Kay

```slide
{
  "layout": "quote",
  "transition": "flip"
}
```

---

# Simplicity is the ultimate sophistication

```slide
{
  "layout": "statement",
  "transition": "blur"
}
```

---

## Centered slide

Content centered vertically and horizontally.

```slide
{
  "layout": "center",
  "transition": "rise"
}
```

---

# Cover slide

With a background image and gradient

```slide
{
  "layout": "cover",
  "transition": "wipe"
}
```

---

## Step breaks reveal content

- First point

+++

- Second point (after step 1)

+++

- Third point (after step 2)

```slide
{
  "notes": "Press arrow right to advance each step. **Speaker notes** support markdown.",
  "transition": "zoom"
}
```

---

## Background image, gradient and notes

A slide with a background image, dark gradient and a dim.

```slide
{
  "background": "assets/2e/2ef90d3376b562c292396cbb35855bd790638eec1ece6fdd6d5e3a468e5f3a69.png",
  "backgroundFit": "cover",
  "backgroundPosition": "center",
  "backgroundDim": 35,
  "backgroundGradient": "dark",
  "backgroundGradientStrength": 70,
  "align": "center",
  "notes": "## Speaker notes\n\n- Point one\n- Point two\n\nUse the presenter view to read these.",
  "transition": "fade"
}
```

---

## Linking to a quiz

A slide can launch a linked quiz page during a presentation:

[[DOC-DEV-QUIZ]]

```slide
{
  "layout": "content"
}
```

