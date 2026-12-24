# Customer sign-in presentation — Part 3

Preview only; Parts 1–2 preserved. No deployment, dependencies, account rules, auth requests, validation, route semantics, tokens, database, email configuration, cart, checkout, payment or Admin-screen changes.

## Files changed
- `src/components/site/customer-auth-presentation.tsx`: one shared DialogContent wrapper with one responsive picture and one form slot. Desktop portrait starts at 800px, phone landscape uses the same picture element; only the mounted dialog requests art.
- `src/components/site/customer-auth-dialog.tsx` and `src/routes/login.tsx`: use the shared wrapper. Existing Dialog roots, destinations, completion callbacks and close/navigation behavior remain in their parents.
- `src/components/site/customer-auth-form.tsx`: sign-in heading and supporting line only, now “Welcome back” and “Sign in to view your orders and account.” All state, validation, fields, sign-up, recovery, emailed-link verification and resend handlers unchanged.
- `src/styles.css`: customer-only width, solid theme surface, two columns at desktop, compact phone strip, 16px inputs, 44px controls, contrasting close control, safe-area spacing and short-height decoration collapse. The dialog is the only scroll region.
- `public/images/foxy/login-desktop.webp` and `login-mobile.webp`: owner's supplied pictures converted to WebP, no generated replacements.
- `roadmap.md`: Part 3 completion and limits.

## Checks run
- Latest platform build entry: build OK.
- `bun test src/lib/customer-auth.policy.test.js`: 6 pass, 16 assertions.
- Direct `/login`: 320, 390, 768, 820, 1024 and 1440px in both themes. One form and exactly one artwork request; correct portrait/landscape selection, email retained across mode changes, password visibility, first/last/country fields, recovery/back, Escape closes to Home, no page overflow or page errors.
- Isolated intercepted Auth responses: invalid sign-in displays the existing error; reset displays the existing notice; signup reaches emailed-link verification and disabled resend countdown. No real emails, real credentials or account creation used.
- Existing Shop sign-in control: opens the same dialog, one form, fourteen keyboard Tab steps stay inside the dialog, Close leaves Shop's orders view unchanged. No order submitted.
- Short-screen/keyboard-size simulation: viewport shrinks from 390×674 to 390×320 while input is focused; value and focus remain, art collapses, submit and close reachable. Landscape 768×360 also checked.
- Image-blocked desktop, reduced motion, existing callback-error display, and 200%-equivalent effective CSS viewport checked. This is a layout simulation, not native browser toolbar zoom.
- Desktop light, mobile dark and 820px signup screenshots visually reviewed.

## Screenshot evidence
Sandbox screenshots under `/tmp/browser/p3/`: `login-{width}-{theme}.png`, `signup-{width}-{theme}.png`, `verify-fixture.png`, and `access-{width}-{height}.png`.

## Not exercised
Real successful account sign-in, real emailed verification completion, actual mobile on-screen keyboard, native browser zoom and exact focus restoration to each opener. These existing behaviors were not changed. No publication or production build run; platform checks were used.

## Revert
Restore the request's three edited customer files and customer-only CSS changes from their preceding committed versions; remove the new shared wrapper and the two login WebPs. No data rollback is needed. Preserve Parts 1–2.
