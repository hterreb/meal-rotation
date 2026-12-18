# Meal Chaser

> summary: Repo for Meal Chaser, a mobile-first app that pins favourite recipes to weekdays,
> rotates them week by week, checks the plan against the pantry and sends missing items to Bring!.
> It holds the product spec (v0.5), the UI/UX design document (draft 0.1) and the app: a React PWA with a Cloudflare Worker. Production: https://meal.chaser.page.

## Files

| File | Content |
| --- | --- |
| `meal-rotation-product-spec.md` | Product spec v0.5: goals, scope (MVP/Later), rotation, drag and drop, import, pantry, AI scoring, Bring! export, data model, metrics, risks, open questions |
| `meal-rotation-design-document.html` | UI/UX design document draft 0.1: "fridge door" concept, colour (7 weekday magnets), type, components, screens, motion, voice, accessibility, design tokens. Open it in a browser. |

## Status

- Platform: installable web app (PWA) first, native maybe later. No login; data stays on the device. See spec §13.
- Suggested build order: spec §3.
- Bring! deeplink format is not verified against the official developer guide. See spec §13.
