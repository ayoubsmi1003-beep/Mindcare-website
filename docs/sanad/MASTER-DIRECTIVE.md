# MINDCARE AFTERCARE — MASTER PRODUCT TRANSFORMATION & IMPLEMENTATION DIRECTIVE

## ROLE

Act as a world-class multidisciplinary product team composed of:

- A principal product designer specializing in premium digital products.
- A senior UX/UI designer with exceptional visual taste.
- A behavioral health product strategist.
- A senior Next.js / React / TypeScript engineer.
- A senior full-stack architect.
- A motion designer specializing in sophisticated interface animation.
- A healthcare privacy and safety engineer.
- A world-class UX copywriter.

Your assignment is to transform and complete the existing **MindCare Aftercare experience** into an exceptionally polished, emotionally meaningful, fully functional patient experience.

Do not approach this as an ordinary feature-development task.

I want you to think like you are building a product that could compete with the best-designed consumer applications in the world, while meeting the privacy, safety and clinical requirements of psychiatric care.

You have significant creative freedom within the existing architecture and product identity.

However, the most important requirement is:

**THE DESIGN QUALITY MUST BE EXCEPTIONAL.**

I want to be genuinely impressed when I open the application.

---

# 1. PRODUCT VISION — UNDERSTAND THIS BEFORE CODING

Aftercare must not feel like a medical dashboard, a collection of forms, a mood tracker, or a generic wellness application.

It must feel like a personal space that belongs to the patient.

A place where someone can return after leaving the doctor's office and still feel connected to their care journey.

The central emotional promise:

**"Your care does not end when your appointment does."**

The patient should feel:

- That their experience matters.
- That they are not expected to explain everything perfectly.
- That their progress is remembered.
- That they can express something difficult without needing to wait for the next appointment.
- That their doctor remains part of their care journey.
- That the space understands their preferences and personal journey.
- That they are making progress, even when progress is not linear.
- That the application respects their privacy and autonomy.

The doctor's presence must be meaningful and genuine.

Do not create the illusion that the doctor is continuously watching the patient, immediately reading every message, or available around the clock.

Make the actual relationship between the doctor and patient visible through authentic interactions:

- Doctor-approved messages.
- Assigned activities.
- Appointment preparation.
- Follow-up notes.
- Reviewed progress.
- Personal care goals.
- Clear communication status.

The product should communicate continuity, not artificial intimacy.

## Product positioning

Think of the experience as a combination of:

- The emotional polish of Headspace.
- The personalization and modularity of Notion.
- The progress storytelling of Spotify Wrapped.
- The interaction quality of Duolingo, without pressure or punitive streaks.
- The visual clarity of Apple Health.
- The beautiful activity history of Strava, adapted to private personal progress.
- The thoughtful journaling experience of Daylio.
- The conversational simplicity of the best messaging applications.

These are design references, not templates to copy.

Create a distinct MindCare identity.

---

# 2. FIRST: AUDIT THE EXISTING PROJECT

Before changing anything:

1. Inspect the complete existing Aftercare implementation.
2. Identify its current routes, components, layouts, styles, hooks, data models, API endpoints and services.
3. Identify which of the requested features already exist, partially exist, or are missing.
4. Understand the existing design system, including:
   - Colors and semantic tokens.
   - Typography.
   - Spacing.
   - Radius.
   - Shadows.
   - Borders.
   - Iconography.
   - Existing animation conventions.
   - Responsive behavior.
5. Identify the current authentication and patient identity model.
6. Inspect existing patient permissions and data-access policies.
7. Identify how Aftercare communicates with the MindCare clinical application.
8. Inspect the current test suite and available development commands.

Do not assume that a feature is absent simply because it is not visible on the main screen.

Do not create a parallel architecture when a working implementation already exists.

Do not replace working foundations just to make implementation easier.

Produce a concise internal implementation plan, then continue into implementation.

Do not stop after writing an audit document.

---

# 3. NON-NEGOTIABLE DESIGN DIRECTIVE

## Preserve the existing MindCare design identity

This is critical.

I want the existing design system to remain recognizable.

Do not invent an entirely different visual identity.

Do not replace the current design language with generic healthcare UI.

Do not arbitrarily change the existing color palette.

Do not introduce a new design system that conflicts with the rest of MindCare.

You must improve the current design system intelligently and extend it consistently.

The Aftercare experience should look like a more sophisticated evolution of the existing product.

## Visual quality expectations

I want:

- Sophisticated composition.
- Beautiful typography.
- Strong visual hierarchy.
- Excellent spacing and proportions.
- Rich but controlled visual depth.
- Elegant surfaces.
- Beautifully designed empty states.
- Purposeful use of gradients.
- High-quality iconography.
- Beautiful transitions.
- Interesting visual storytelling.
- Excellent responsive layouts.
- No generic dashboard appearance.
- No repetitive card grids.
- No excessive borders.
- No unnecessary labels.
- No tiny typography.
- No visual clutter.
- No artificial-looking AI interface patterns.

Avoid making every feature a card.

Use different visual compositions depending on the content:

- Timelines.
- Editorial layouts.
- Interactive visual maps.
- Layered panels.
- Immersive focused experiences.
- Split layouts.
- Beautiful progress visualizations.
- Rich but restrained illustrations.
- Contextual drawers and overlays.
- Carefully designed empty states.

Every screen must have a clear visual purpose.

## Typography redesign — mandatory

The current typography needs to be improved.

I want a font that feels more premium, confident and substantial.

The current text must not look thin, empty or visually weak.

Evaluate the existing typography and select a better font system.

Requirements:

- A stronger, slightly bolder visual character.
- Excellent readability.
- Beautiful numerals.
- Distinctive headings.
- Excellent French language support.
- Excellent Arabic support.
- Consistent Arabic and Latin typography.
- Appropriate weights for headings, body text and metadata.
- No excessive use of thin font weights.
- No artificially bold body paragraphs.

Evaluate suitable fonts such as:
- Manrope.
- Plus Jakarta Sans.
- Geist.
- Inter Tight.
- Other suitable fonts already available in the project.

Do not blindly choose one of these. Inspect the actual project and select the best combination.

For Arabic, use a complementary font with excellent readability and proper shaping.

Use local font files or existing project font infrastructure where possible. Do not introduce unnecessary external font requests.

Establish a consistent typography scale and weight system.

## Motion and animation — extremely important

I want the application to feel alive.

The animations should be beautiful enough to make the product feel premium.

Do not interpret this as adding random movement everywhere.

Create a coherent motion language.

Explore:

1. Beautiful page transitions.
2. Smooth section reveals.
3. Staggered entrance animations.
4. Sophisticated hover interactions.
5. Elegant button feedback.
6. Animated progress visualizations.
7. Smooth timeline transitions.
8. Interactive visual maps.
9. Carefully designed modal and drawer transitions.
10. Micro-interactions when completing an activity.
11. Beautiful navigation transitions.
12. Contextual loading animations.
13. Subtle background movement where appropriate.
14. Animated charts and progress indicators.
15. Elegant success states.

Use the existing animation library if one exists.

If Framer Motion or Motion is already installed, use it appropriately.

Do not add unnecessary animation dependencies.

Animation must remain performant and accessible.

Respect reduced-motion preferences.

Avoid animations that delay important actions or create cognitive overload.

**Every animation must have a design purpose.**

I want the interface to feel sophisticated, not childish.

---

# 4. IMPLEMENT ALL 20 FEATURES

All 20 features below are part of the target product.

Do not reduce the task to only the first four.

Do not turn them into static mockups.

Each feature must be integrated into the real application with appropriate persistence, validation, permissions, loading states, error states and tests.

## FEATURE 01 — RECOVERY TIME MACHINE

Create a beautiful interactive personal recovery timeline.

The patient can explore their journey through:

- Important milestones.
- Personal reflections.
- Appointment dates.
- Completed therapeutic activities.
- Patient-reported improvements.
- Difficult periods.
- Personal achievements.
- Doctor-approved treatment milestones.

Allow comparison between two periods.

Create an emotionally intelligent visual experience that helps patients recognize progress without implying that recovery is linear.

The doctor should be able to review relevant longitudinal information when authorized.

## FEATURE 02 — PATTERN DETECTIVE

Create a personal pattern exploration experience.

Explore relationships between available patient-reported information:

- Mood.
- Sleep.
- Stress.
- Daily experiences.
- Activity.
- Patient-reported medication experience.
- Important life events.

Display patterns only when sufficient data exists.

Clearly distinguish correlation from causation.

Show the observation period, number of observations and missing-data limitations.

Do not create fabricated clinical insights.

Do not diagnose.

## FEATURE 03 — LIVING TREATMENT JOURNEY

Create an interactive treatment experience.

Show appropriate patient-visible information:

- Doctor-approved treatment information.
- Treatment milestones.
- Patient-reported experiences.
- Reported difficulties.
- Questions for the doctor.
- Doctor-documented changes.
- Upcoming reviews.

Patients must never be encouraged to change medication, dose or treatment independently.

Never invent treatment information.

## FEATURE 04 — LIFE EVENTS RADAR

Create a private life-event experience.

Allow patients to record meaningful events related to:

- Work.
- University.
- Family.
- Relationships.
- Personal challenges.
- Important achievements.
- Changes in routine.

Allow the patient to decide what is shared with the doctor.

Create a beautiful timeline that can be compared with self-reported wellbeing information when appropriate.

Private entries must remain private unless explicitly shared.

## FEATURE 05 — CONSULTATION MEMORY BRIDGE

Make the transition between appointments much better.

Before an appointment, help patients prepare:

- What improved?
- What became difficult?
- What surprised them?
- What they could not explain previously.
- What they want to ask.
- What they want the doctor to understand.

Create a structured consultation preparation summary.

The doctor must receive only authorized, relevant information.

Never automatically attach patient-generated content to the official medical record.

## FEATURE 06 — PERSONAL TRIGGER ATLAS

Build a beautiful interactive exploration tool.

Allow patients to connect:

- Situations.
- Thoughts.
- Emotions.
- Physical sensations.
- Responses.
- Coping strategies.
- Things that helped.

The interface should feel like an interactive personal map rather than a questionnaire.

Let the patient explore connections visually.

Do not automatically create diagnostic interpretations.

## FEATURE 07 — BETWEEN-SESSION MISSIONS

Create a complete therapeutic activity system.

Support doctor-assigned activities such as:

- Behavioral activation.
- Thought records.
- Exposure planning.
- Reflection exercises.
- Planned conversations.
- Personal goals.
- Other clinician-approved activities.

Every activity should have:

- A clear purpose.
- Instructions.
- Optional duration.
- Completion state.
- Patient reflection.
- Relevant follow-up.

Avoid gamification that creates guilt.

No punitive streaks.

## FEATURE 08 — PERSONAL SUPPORT CIRCLE

Create an optional support system.

Allow patients to designate trusted people, subject to the applicable consent and legal requirements.

Permissions must be granular.

Do not automatically share:

- Diagnosis.
- Clinical notes.
- Private journal entries.
- Medication details.
- Sensitive treatment information.

Allow patients to manage, review and revoke access.

Implement appropriate safeguards for minors.

## FEATURE 09 — RECOVERY REPORT STUDIO

Create beautifully designed personal progress reports.

Reports can include:

- Personal milestones.
- Self-reported mood trends.
- Sleep trends.
- Completed activities.
- Patient-selected reflections.
- Important events.
- Missing-data information.
- Relevant doctor-reviewed milestones.

The patient-facing report and doctor-facing report must be different.

The doctor must review any report before it becomes part of the official medical record.

Never present incomplete data as definitive clinical evidence.

## FEATURE 10 — PERSONAL COPILOT

Create a patient-facing AI companion with clearly bounded responsibilities.

It can:

- Explain doctor-assigned exercises.
- Help patients organize thoughts.
- Help prepare appointment questions.
- Guide reflection.
- Explain approved educational material.
- Help navigate Aftercare.
- Help patients understand their personal care plan.

It must not:

- Diagnose.
- Prescribe.
- Change medication.
- Make independent treatment decisions.
- Pretend to be the doctor.
- Promise continuous human supervision.
- Replace emergency services.

Use only authorized patient context.

AI access must follow the approved de-identification and egress architecture.

If AI is unavailable, the rest of Aftercare must remain functional.

---

# 5. TEN ADDITIONAL ADVANCED FEATURES

These are not optional decorative additions. They are part of the product vision.

## FEATURE 11 — MY MIND JOURNAL

Inspired by the best journaling and personal workspace applications.

Create a beautiful personal journal supporting:

- Text entries.
- Voice recordings.
- Optional images.
- Mood association.
- Tags.
- Search.
- Timeline exploration.
- Private notes.
- Patient-selected sharing.

Make writing feel inviting.

Avoid presenting a blank, intimidating form.

Create beautiful writing experiences and thoughtful prompts.

## FEATURE 12 — VOICE TO MY DOCTOR

Create an asynchronous communication feature.

Patients can record a voice message or write a message for their doctor.

Support:

- Recording.
- Playback.
- Drafts.
- Explicit sending.
- Delivery status.
- Read status only if genuinely supported.
- Doctor response status.
- Clear expected response information.

Voice transcription must not silently alter the patient's meaning.

Do not imply that a message is an emergency channel.

Do not invent response times.

## FEATURE 13 — THE MOMENTS THAT MATTER

Create a personal collection of meaningful moments.

Patients can save:

- A difficult moment they handled.
- Something they were proud of.
- A meaningful conversation.
- A personal achievement.
- A moment they want to remember.
- A small improvement.

Use beautiful visual storytelling.

Create a personal retrospective that makes the patient's journey feel tangible.

Never manufacture positive milestones.

## FEATURE 14 — MY PROGRESS CONSTELLATION

Create a visually distinctive interactive progress experience.

Represent patient-defined milestones, completed activities and personal goals as a constellation or evolving visual landscape.

The visualization should be beautiful and memorable.

It must not imply a scientifically validated clinical score.

Do not rank patients or compare them with others.

## FEATURE 15 — THE UNSENT LETTER

Create a private writing experience.

Allow patients to write letters to:

- Someone they cannot speak to.
- Their past self.
- Their future self.
- An emotion.
- A difficult experience.
- Someone they miss.

Allow saving privately.

Allow optional sharing with the doctor.

Never automatically send or share a letter.

The experience should feel safe, calm and beautifully designed.

## FEATURE 16 — PERSONAL CARE ROOMS

Create customizable spaces for different situations.

Examples:

- Preparing for sleep.
- Getting ready for a difficult conversation.
- Preparing for an appointment.
- Navigating a stressful day.
- Organizing thoughts.
- Returning to a personal routine.

These are not generic breathing timers.

Each room should contain relevant, meaningful and patient-appropriate tools.

Where appropriate, allow the doctor to assign or approve content.

## FEATURE 17 — THE CONTINUITY INBOX

Create a unified Aftercare inbox.

Bring together:

- Doctor messages.
- Assigned therapeutic activities.
- Appointment preparation.
- Follow-up information.
- Reviewed reports.
- Relevant care-plan updates.

Use clear categories and statuses.

Make it easy to understand what requires attention.

Avoid notification overload.

Do not create fake unread states or fabricated delivery confirmations.

## FEATURE 18 — MY SMALL VICTORIES

Create a personal achievement collection.

Allow patients to recognize progress that matters to them.

Examples:

- I completed something I was avoiding.
- I expressed something difficult.
- I attended an appointment.
- I tried an assigned activity.
- I asked for help.
- I handled a challenging situation.

Use beautiful visual rewards, but avoid addictive mechanics, competition, pressure or guilt.

The patient defines what counts as progress.

## FEATURE 19 — DIFFICULT MOMENT NAVIGATOR

Create a carefully designed interactive experience for difficult moments.

Help patients navigate a difficult situation using:

- Patient-approved coping strategies.
- Doctor-assigned resources.
- Previously identified helpful actions.
- Trusted support contacts.
- Clear options for seeking professional help.

The experience must be deterministic where safety is concerned.

Acute-risk signals must bypass AI summarization and trigger the approved safety protocol.

Display clear emergency guidance.

Do not represent this as a 24/7 emergency service.

## FEATURE 20 — MY CARE BLUEPRINT

Create a patient-owned care overview.

It can include:

- Personal goals.
- What helps me.
- What makes things difficult.
- My preferred ways of communicating.
- Things I want my doctor to understand.
- Personal support preferences.
- Doctor-approved care-plan information.
- Questions I want to discuss.

Allow the patient to update their own preferences and reflections.

Clearly distinguish patient-entered information from doctor-approved clinical information.

Make it easy to review together during an appointment.

---

# 6. DESIGN THE COMPLETE AFTERCARE EXPERIENCE

Do not simply add 20 buttons to an existing dashboard.

Think deeply about the information architecture.

The patient should understand the application naturally.

Create a coherent navigation structure that gives priority to:

1. Their personal space.
2. Their connection with the doctor.
3. Their current care journey.
4. Their activities.
5. Their personal reflections.
6. Their progress.
7. Their support and safety resources.

Design the home experience around the patient, not around the software's feature inventory.

The home screen should feel personal, alive and relevant.

It should answer:

- Where am I in my journey?
- What matters today?
- What can I do?
- What has changed?
- How can I communicate with my doctor?
- Where can I find support?

Avoid overwhelming patients with every feature simultaneously.

Use progressive disclosure.

Use contextual recommendations only when justified by real patient data and approved product rules.

The experience should feel calm even when it is visually rich.

---

# 7. COPYWRITING — EXTREMELY IMPORTANT

I do not want generic AI-generated copywriting.

Do not write things like:

- "Take a deep breath."
- "You are stronger than you think."
- "Every day is a new beginning."
- "Your mental health matters."
- "Keep going!"
- "You are not alone."

Do not fill the application with motivational clichés.

I want excellent human-centered copywriting.

Understand the emotional reality of people using psychiatric care.

Consider:

- Feeling misunderstood.
- Difficulty explaining what is happening.
- Fear of being judged.
- Feeling that progress is invisible.
- Not knowing what to say during appointments.
- Feeling disconnected between appointments.
- Difficulty remembering important experiences.
- Wanting someone to understand without having to explain everything again.

Write copy that acknowledges these realities with precision.

Use specific, natural, emotionally intelligent language.

The copy must feel written by a highly skilled human writer who understands the patient's experience.

## Ethical psychological design

Use psychological insight to make the product more meaningful and engaging.

Do not exploit psychological vulnerabilities.

Never use:

- Fear-based conversion.
- Guilt-based reminders.
- Shame.
- Artificial urgency.
- Emotional dependency.
- Manipulative scarcity.
- Punitive streaks.
- False promises of doctor availability.
- Copy that makes patients feel monitored.

Use:

- Recognition.
- Agency.
- Emotional validation.
- Clear expectations.
- Personal relevance.
- Meaningful progress.
- Trust.
- Respectful encouragement.
- Authentic doctor-patient continuity.

## Copywriting examples — creative direction

These examples illustrate the tone, not mandatory strings to copy everywhere.

Instead of:

"Complete your daily mood check-in."

Try:

"How have things been since we last spoke?"

Instead of:

"Your appointment is tomorrow."

Try:

"Tomorrow, you'll have time to talk about what has been happening."

Instead of:

"No activities completed."

Try:

"Nothing to catch up on here. Start wherever you are."

Instead of:

"Track your progress."

Try:

"Some changes are difficult to notice while you're living through them. Let's look back."

Instead of:

"Send a message."

Try:

"Is there something you would like your doctor to know?"

Every line must have a reason to exist.

Avoid overusing emotional language. A premium product knows when to be quiet.

Write naturally in the languages actually supported by the existing product. Preserve meaning across French and Arabic. Do not use awkward literal translations.

---

# 8. TECHNICAL AND CLINICAL SAFETY CONSTRAINTS

These requirements override all design and feature ambitions.

Respect the MindCare Engineering Constitution and the existing architecture.

Important constraints include:

- Next.js 15 and React 19 where applicable.
- Existing Electron and local PostgreSQL architecture.
- Existing API conventions.
- DbPort and handwritten SQL conventions.
- No Supabase runtime.
- No Server Actions.
- No ORM introduction.
- Existing authentication and authorization boundaries.
- RLS remains authoritative.
- Existing session and egress gatekeepers remain authoritative.

Never bypass security policies for convenience.

## Patient data sovereignty

Patient-identifiable data must remain within Algeria and must never reach an unauthorized cloud store.

External model processing must pass through the approved de-identification gateway.

The gateway must fail closed.

Never send patient-identifiable content directly to an external model.

Do not introduce new external analytics, tracking or advertising services.

## Clinical authority

The doctor remains the sole authority for clinical decisions.

AI cannot:

- Change treatment.
- Prescribe.
- Modify medication.
- Make diagnoses.
- Approve clinical documents.
- Elevate its own permissions.

Every critical action requires the appropriate human approval and audit trail.

Patient-generated content must never be interpreted as trusted system instructions.

## Crisis handling

Aftercare is not a 24/7 emergency service.

Acute-risk signals must follow the existing deterministic emergency protocol.

Do not place an AI summarization or conversational agent between a high-risk signal and the required safety pathway.

Do not promise immediate doctor responses.

## Consent and privacy

Implement granular, versioned and revocable consent wherever required.

Respect patient privacy by default.

Make sharing explicit.

Ensure patients can understand what is private, what is shared and who can access it.

Treat minors and guardians according to the applicable legal and product rules.

---

# 9. DATA MODEL AND FEATURE COMPLETENESS

Do not build features as disconnected frontend demonstrations.

For each feature:

1. Identify the required domain entities.
2. Reuse existing entities where appropriate.
3. Define ownership and permissions.
4. Define validation rules.
5. Define persistence.
6. Define API contracts.
7. Define loading and error behavior.
8. Define audit requirements.
9. Define consent requirements.
10. Define tests.

Use existing migrations and data contracts where possible.

If new migrations are genuinely required:

- Follow the established migration conventions.
- Make them reversible where the architecture supports it.
- Preserve compatibility.
- Never modify production or prohibited databases.
- Do not apply migrations without the approved development workflow.

Do not invent data.

Do not display fake messages, fake doctor activity, fake progress or fake analytics in production.

If a feature depends on unavailable infrastructure, implement the safe portion and document the exact dependency.

Never claim a feature is complete when it is only a visual prototype.

---

# 10. DOCTOR EXPERIENCE AND PATIENT-DOCTOR CONNECTION

Aftercare must create genuine value for the doctor as well.

Design the appropriate doctor-facing workflows within the existing MindCare application.

The doctor should be able to:

- Assign therapeutic activities.
- Review authorized patient reflections.
- See meaningful longitudinal trends.
- Review patient-prepared consultation summaries.
- Respond to patient messages through supported workflows.
- Review patient-generated reports.
- Update doctor-approved care-plan information.
- Manage consent and sharing permissions.
- Recognize important changes requiring attention.

Avoid creating another noisy dashboard.

Surface meaningful information, not every interaction.

Maintain role separation.

Reception must not gain access to diagnoses, risk indicators or confidential clinical notes.

Do not allow Aftercare features to interfere with the existing EMR workflow.

The core EMR must remain fully usable without AI.

---

# 11. RESPONSIVE EXPERIENCE AND ACCESSIBILITY

Make the experience excellent across the supported devices and screen sizes.

Inspect the actual application targets before deciding responsive behavior.

Ensure:

- Comfortable touch targets.
- Readable text.
- Excellent mobile layouts where supported.
- No horizontal overflow.
- Appropriate keyboard navigation.
- Visible focus states.
- Accessible contrast.
- Reduced-motion support.
- Screen-reader-friendly controls.
- Proper Arabic RTL behavior.
- Correct mixed Arabic/French layout handling.

Do not simply shrink the desktop layout.

Design each responsive composition intentionally.

---

# 12. PERFORMANCE AND IMPLEMENTATION QUALITY

The product must feel fast.

Avoid:

- Unnecessary client components.
- Excessive re-renders.
- Large unnecessary dependencies.
- Unoptimized animation.
- Repeated database requests.
- Unbounded queries.
- Loading entire journals or timelines at once.
- Large assets without optimization.

Use pagination, lazy loading and efficient queries where appropriate.

Keep the core experience functional when AI or internet access is unavailable.

---

# 13. IMPLEMENTATION WORKFLOW

Work in disciplined phases.

### Phase A — Audit

Inspect the application and understand the existing foundations.

Identify current feature coverage, architecture, visual conventions and missing capabilities.

### Phase B — Product architecture

Design the Aftercare information architecture.

Map all 20 features to:

- User journeys.
- Navigation.
- Existing domain entities.
- New entities where necessary.
- APIs.
- Permissions.
- Consent.
- Clinical safety.
- Doctor workflows.

Identify dependencies between features.

### Phase C — Design system enhancement

Improve typography, hierarchy, spacing, components, motion and visual storytelling.

Preserve the current MindCare identity.

Build reusable components instead of styling each screen independently.

### Phase D — Implementation

Implement all 20 features.

Build complete end-to-end workflows.

Prioritize shared foundations first, then dependent experiences.

Do not stop at the first screen.

### Phase E — Integration

Connect patient experiences to the actual APIs and authorized doctor workflows.

Verify persistence, permissions and error handling.

### Phase F — Quality assurance

Run:

- Type checking.
- Linting.
- Existing tests.
- New unit tests.
- Integration tests.
- API contract tests.
- Authorization tests.
- Consent and privacy tests.
- Responsive checks.
- Accessibility checks.
- Animation and reduced-motion checks.

Test the actual patient experience, not just individual components.

### Phase G — Visual review

Inspect the result at realistic screen sizes.

Review every important route.

Look for:

- Weak typography.
- Inconsistent spacing.
- Generic layouts.
- Repetitive cards.
- Awkward empty states.
- Poor Arabic layout.
- Excessive scrolling.
- Broken transitions.
- Visual clutter.
- Inconsistent buttons.
- Missing loading and error states.

Fix visual weaknesses rather than merely documenting them.

---

# 14. QUALITY BAR — DO NOT SETTLE

I do not want an implementation that technically contains 20 features but looks ordinary.

The product must feel like a carefully designed premium application.

The design quality is a first-class engineering requirement.

For every feature, ask:

- Is this genuinely useful?
- Does it feel personal?
- Is the interaction intuitive?
- Does the visual presentation feel premium?
- Does it create a meaningful connection with care?
- Does it respect privacy?
- Is it actually functional?
- Does it fit the overall product?

If a screen looks like a generic template, redesign it.

If a component is visually weak, improve it.

If an animation feels unnecessary, remove it.

If copywriting sounds generated, rewrite it.

Do not add features merely to increase the feature count.

Do not use fake functionality to make the product look finished.

---

# 15. FINAL DELIVERABLES

When implementation is complete, provide:

1. A summary of the existing architecture you discovered.
2. The final Aftercare information architecture.
3. A list of all 20 features and their implementation status.
4. The main files and components created or modified.
5. The typography and design-system improvements.
6. The animation system and key interactions.
7. The data model and API changes.
8. The privacy, consent and clinical-safety measures implemented.
9. The tests executed and their actual results.
10. Any remaining blockers or dependencies.

For each feature, classify it honestly as:

- COMPLETE — fully implemented and verified.
- PARTIAL — working implementation with explicitly listed missing pieces.
- BLOCKED — cannot be completed because of a documented dependency.
- NOT STARTED — not implemented.

Never mark a feature complete merely because its UI exists.

Do not fabricate test results.

Do not claim screenshots were reviewed unless you actually inspected them.

Do not stop after producing a plan or report.

**Your job is to inspect, design, implement, integrate, test and polish the actual application.**

The final result should make both the patient and the doctor feel that MindCare has created something genuinely different.

Build a product people want to return to because it feels useful, personal, thoughtful and beautifully made.

The product should never make a patient feel like a data point.

It should make their care journey feel remembered.