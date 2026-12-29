# Design

This app's look was approved by the CEO in a clickable prototype (v6, `proto-20261229092758-d97f1d`): https://atlas-ai-pilot.shyftops.io/dashboard/prototypes/proto-20261229092758-d97f1d/v6.
It replaces the design-system preset. The tokens live in `theme.css`; change them there, not in components.

## Look

- Mode: light (the dark version is the same look behind `data-theme`).
- Background #fdf6f0, cards #ffffff, text #2a1520, muted #f6e9e4, borders #ecd8d1.
- Primary #b45309 (text on it #ffffff); accent #9f1239 (text on it #ffffff).
- Body font `dm-sans`, heading font `fraunces`, radius `lg`.

## Tokens

Colours: `--background`, `--foreground`, `--card`, `--muted`, `--muted-foreground`, `--border`, `--primary`,
`--primary-foreground`, `--accent`, `--accent-foreground`, `--success`, `--warning`, `--destructive`, and one
category colour per kind of thing: `--chart-1` to `--chart-6`. Fonts: `--font-body`, `--font-heading`. Radius:
`--radius`.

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
