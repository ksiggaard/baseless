---
id: DOC-DEV-QUIZ
title: Showcase quiz — every question type
created_at: "2026-12-31T12:00:00Z"
updated_at: "2026-12-31T12:00:00Z"
created_by: baseless
last_edited_by: baseless
icon: "material:quiz"
icon_color: purple
order: 2
page_type: quiz
quiz_auto_advance: false
quiz_auto_advance_seconds: 5
quiz_background: assets/e7/e73fe532b98672a540c8f194fbdc4118bcbb456908afdd33c2c966390e20352b.png
quiz_default_delay: 4
quiz_default_time: 20
quiz_intro_animate: true
quiz_scoring: partial
quiz_shuffle_answers: false
quiz_shuffle_questions: false
quiz_sounds: true
quiz_speed_bonus: true
quiz_theme: baseless
section: SEC-DEV-PLAY
summary: Single answer, multiple answers, closest number, put in order, pick a date and memory (show, then ask) — with rounds, timers and explanations.
tags: [dev, quiz]
---
## Which planet is closest to the Sun?

???

- [x] Mercury
- [ ] Venus
- [ ] Earth
- [ ] Mars

```quiz
{
  "id": "q-planet",
  "timeLimit": 15,
  "points": 1000,
  "answerDelay": 2,
  "explanation": "Mercury orbits closest to the Sun."
}
```

---

## Which of these are prime numbers?

???

- [x] 2
- [x] 3
- [ ] 4
- [ ] 9
- [x] 7

```quiz
{
  "id": "q-primes",
  "type": "multiple",
  "scoring": "partial",
  "timeLimit": 25,
  "points": 1000,
  "explanation": "2, 3 and 7 are prime."
}
```

---

## In what year did the first iPhone launch?

```quiz
{
  "id": "q-iphone-year",
  "type": "number",
  "answer": 2007,
  "step": 1,
  "min": 1990,
  "max": 2020,
  "thousands": false,
  "input": "stepper",
  "scoring": "proximity",
  "unit": "",
  "timeLimit": 20,
  "points": 1000,
  "explanation": "The original iPhone launched in 2007."
}
```

---

## How many minutes are in a day?

```quiz
{
  "id": "q-minutes-day",
  "type": "number",
  "answer": 1440,
  "step": 60,
  "min": 0,
  "max": 2880,
  "thousands": true,
  "decimals": 0,
  "input": "slider",
  "scoring": "closest",
  "timeLimit": 20,
  "points": 1000,
  "explanation": "24 × 60 = 1440 minutes."
}
```

---

## Put these events in chronological order

```quiz
{
  "id": "q-order-events",
  "type": "ordering",
  "items": [
    "The Moon landing",
    "The Berlin Wall fell",
    "First Harry Potter book",
    "First Black US president"
  ],
  "scoring": "exact",
  "timeLimit": 30,
  "points": 1500,
  "explanation": "1969 → 1989 → 1997 → 2008."
}
```

---

## Put these planets in order from the Sun

```quiz
{
  "id": "q-order-planets",
  "type": "ordering",
  "items": [
    "Mercury",
    "Venus",
    "Earth",
    "Mars"
  ],
  "scoring": "partial",
  "timeLimit": 25,
  "points": 1000
}
```

---

## When did the Berlin Wall fall?

```quiz
{
  "id": "q-date-wall",
  "type": "date",
  "precision": "year",
  "answer": 1989,
  "min": 1900,
  "max": 2000,
  "timeLimit": 20,
  "points": 1000,
  "explanation": "The wall fell on 9 November 1989."
}
```

---

## When did the first iPhone launch? (exact day)

```quiz
{
  "id": "q-date-iphone",
  "type": "date",
  "precision": "day",
  "answer": "2007-01-09",
  "min": "2005-01-01",
  "max": "2010-12-31",
  "timeLimit": 25,
  "points": 1500,
  "explanation": "Steve Jobs announced it on 9 January 2007."
}
```

---

## Which century did the printing press appear?

```quiz
{
  "id": "q-date-press",
  "type": "date",
  "precision": "century",
  "answer": 1400,
  "timeLimit": 20,
  "points": 1000
}
```

---

## Round 2 — Media & background

Questions with an image and a per-question background.

```quiz
{
  "round": "Round 2 — Media & background",
  "roundTime": 0,
  "icon": "🎬",
  "backgroundImage": "assets/77/7763af35a2b2842494985792cec094497724f7edf0ad641b5bb5aee8ea5bb216.png",
  "backgroundDim": 40
}
```

---

![Sunset background](assets/77/7763af35a2b2842494985792cec094497724f7edf0ad641b5bb5aee8ea5bb216.png){width=320}

## Which colour dominates the sunset above?

???

- [x] Orange
- [ ] Blue
- [ ] Green
- [ ] Purple

```quiz
{
  "id": "q-img-colour",
  "timeLimit": 20,
  "points": 1000,
  "backgroundImage": "assets/e7/e73fe532b98672a540c8f194fbdc4118bcbb456908afdd33c2c966390e20352b.png",
  "backgroundDim": 30
}
```

---

## Round 3 — Timed warm-up

```quiz
{
  "round": "Round 3 — Timed warm-up",
  "roundTime": 10,
  "icon": "⏱️"
}
```

---

## 12 × 12 = ?

```quiz
{
  "id": "q-maths",
  "type": "number",
  "answer": 144,
  "step": 1,
  "min": 0,
  "max": 200,
  "timeLimit": 10,
  "points": 500,
  "scoring": "closest"
}
```

---

## Pick the odd one out

???

- [x] Rectangle
- [ ] Circle
- [ ] Triangle
- [ ] Square

```quiz
{
  "id": "q-odd-one",
  "timeLimit": 15,
  "points": 1000,
  "explanation": "A rectangle is the only one that does not have rotational symmetry in the same way."
}
```

---

![Group photo](assets/04/04bc7d79f60fcf7067160a237a05c629d298b8b1d74edd64b75fb87c8f40e115.png){width=480}

???

## How many people wore blue shirts?

???

- [ ] 4
- [x] 6
- [ ] 8
- [ ] 10

```quiz
{
  "id": "q-memory-blue",
  "type": "memory",
  "askType": "single",
  "showTime": 8,
  "timeLimit": 20,
  "points": 1000,
  "explanation": "Look closely: six people are wearing blue shirts."
}
```

---

![Group photo](assets/04/04bc7d79f60fcf7067160a237a05c629d298b8b1d74edd64b75fb87c8f40e115.png){width=480}

???

## How many people were smiling?

```quiz
{
  "id": "q-memory-smiling",
  "type": "memory",
  "askType": "number",
  "showTime": 6,
  "answer": 9,
  "step": 1,
  "min": 0,
  "max": 20,
  "thousands": false,
  "timeLimit": 20,
  "points": 1000,
  "explanation": "Nine people were smiling."
}
```
