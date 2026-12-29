# Working in this repo

The UI of this app was approved by the CEO as a clickable prototype before any code was written (v6,
`proto-20261229092758-d97f1d`): https://atlas-ai-pilot.shyftops.io/dashboard/prototypes/proto-20261229092758-d97f1d/v6. Build what was approved. Each UI ticket in Jira lists its
screens and has their approved screenshots attached.

## The approved screens are already here

Each approved screen is real starting code, served as the page `/<screen id>` by `frontend/app/[screen]/page.tsx`:

- `welcome`: `frontend/screens/welcome.tsx`
- `consent`: `frontend/screens/consent.tsx`
- `about-you`: `frontend/screens/about-you.tsx`
- `questions`: `frontend/screens/questions.tsx`
- `generating`: `frontend/screens/generating.tsx`
- `report`: `frontend/screens/report.tsx`
- `download`: `frontend/screens/download.tsx`
- `feedback`: `frontend/screens/feedback.tsx`
- `study`: `frontend/screens/study.tsx`

- Their data is sample data in `frontend/data.ts`: replace it with real API calls, screen by screen.
- Shared components are in `frontend/components/ui/`; navigation between screens is `go(id)` from `frontend/lib/router.ts`.
- Wire these files; do not rebuild them. A layout change needs a reason in the PR description.

## Aceternity components

The approved screens use these animated components, already in `frontend/components/aceternity/`:

- `background-gradient`: Smooth, static gradient backgrounds. Reduced motion: The gradient glow stays at its starting position.
- `dotted-glow-background`: Subtle dotted pattern with glowing effect. Reduced motion: A still field of dots at mixed brightness, some glowing.
- `encrypted-text`: Matrix-style encrypted text reveal. Reduced motion: The real text shows at once, never scrambled.
- `flip-words`: Words rotating/flipping in sequence. Reduced motion: The word changes on its timer as a plain swap.
- `glowing-effect`: Soft glowing light effect. Reduced motion: The glowing border arc jumps to the pointer instead of sweeping round.
- `hover-border-gradient`: Animated gradient border on hover. Reduced motion: The border light stays still and switches to the highlight on hover.
- `loader`: Various loading spinner animations. Reduced motion: Still dots, a filled bolt, or plain text.
- `stateful-button`: Button with multi-state transitions (loading, success, error). Reduced motion: Loading and success icons still appear, without spinning or scaling.
- `tooltip-card`: Cards with built-in tooltip functionality. Reduced motion: The tooltip appears at once instead of springing open.

- Reuse them; do not rebuild them with plain components or another animation library.
- Keep `'use client'` at the top of each, and keep every animation working with `prefers-reduced-motion`.
- They keep Aceternity's own colours, as approved in the prototype: do not move them to theme tokens. Their `dark:` colours follow `data-mode` on `<html>`.
- To add another Aceternity component, take it from Atlas's reviewed catalog (`prototype-kits/aceternity/catalog.json`, its origin URL), put it in the same folder, and say so in the PR description.

## Rules for UI work

- Match the approved screens in structure, content, copy and hierarchy. A departure needs a reason in the PR description.
- Colours, fonts and radius come only from the variables in `frontend/app/theme.css`. Never write a hex value, `rgb()` or a Tailwind palette colour in a component.
- Give each kind of thing (a category, a status) the same `--chart-N` colour and icon on every screen, as the prototype does.
- Phone screens are designed for 390px and desktop screens for 1280px; each screen should also work at the other width.
- Keep both modes working: never assume the background colour.
- Nothing listed under "Out of scope" gets UI.

## Approved look

- Mode: light (the dark version is the same look behind `data-theme`).
- Background #fdf6f0, cards #ffffff, text #2a1520, muted #f6e9e4, borders #ecd8d1.
- Primary #b45309 (text on it #ffffff); accent #9f1239 (text on it #ffffff).
- Body font `dm-sans`, heading font `fraunces`, radius `lg`.

## Fonts

Installed and imported for you in a Next.js or Vite app; in another framework, install `@fontsource/dm-sans`, `@fontsource/fraunces` and import `@fontsource/dm-sans/400.css`, `@fontsource/dm-sans/600.css`, `@fontsource/dm-sans/700.css`, `@fontsource/fraunces/700.css` once in the app's entry.

## Approved screens

- `welcome`: Welcome (Participant, phone). Introduces the check with an interactive 3D body and floating nutrition cubes, and starts the journey.
- `consent`: Consent (Participant, phone). Explicit consent and age confirmation before any question.
- `about-you`: About you (Participant, phone). Age, gender, height, weight and a required diet preference, with a live BMI indicator.
- `questions`: Questions (Participant, phone). Adaptive MCQs. Dietary questions follow the chosen diet preference.
- `generating`: Making your report (Participant, phone). Shows report progress next to a scanning 3D digestive system.
- `report`: Your report (Participant, desktop). Scores, concerns, a diet plan matching the chosen preference with a label, and lifestyle advice.
- `download`: Download PDF (Participant, phone). Previews the PDF diet plan with its preference label and saves the file.
- `feedback`: Feedback (Participant, phone). Anonymous multiple-choice feedback after the report.
- `study`: Pilot health (Study lead, desktop). Aggregate pilot metrics and the pre-launch gates.

## Flows

- Consent → basics and diet preference → adaptive questions → report and PDF → anonymous feedback

## Decisions from the review

- Assumed: Subject: an Indian adult wellness pilot. Audience: adults 18+ on their phones. Job: finish the check and get a report they trust. The theme stays warm, with DM Sans and Fraunces.
- Assumed: The diet preference is held in memory for the session only, so nothing is stored. A screen opened directly, before About you, shows the vegetarian plan.
- Assumed: The 3D body and nutrition cubes are CSS 3D with motion, not WebGL. They tilt with the pointer, sway on their own and hold still under reduced motion. A production build would use React Three Fiber.
- Assumed: No Aceternity component was added to Welcome, Making your report or Your report. The new 3D scene is custom, and the existing Aceternity pieces stay. Making your report keeps its loader.
- Assumed: Vegetarian excludes meat, fish and eggs. Eggs sit under non-vegetarian, and the vegetarian questions offer 'Eggless' as an option. Non-vegetarian meals carry a red mark.
- Assumed: Non-vegetarian participants get a question on how meat or fish is cooked. Vegetarians get a protein-foods question. Total questions are now 7.
- Assumed: Consent already matched the shared phone layout, so it is unchanged.
- Assumed: The 3D scene is a layered body with the gut drawn inside, not an anatomical model.
