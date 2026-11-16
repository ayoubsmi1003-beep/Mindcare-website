# MindCare Aftercare — master implementation plan

Approved 16 November 2026; execution begins on codex/aftercare-master in the website and selected clean C:\MindCare\alexa-v8-final checkout. Website baseline bdd1cee; clinic baseline dac73f86. Spec: MASTER-DIRECTIVE.md plus decisions below. No implementation decision may weaken clinical permissions or convert the fictional cloud database into a real-patient database.

## Task / scope / entrypoint / stop condition
TASK: deliver all 20 master-product experiences, with real persistence and authorized clinician workflows, and a reference-led glassy lavender visual transformation.
SCOPE: patient website, narrowly added Aftercare services/SQL/UI in the selected clinic source, isolated synthetic test databases, new Desktop proof gallery. Preserve existing public website, permanent fictional demo/profile/password/data, installed clinic app and all live databases. No deployment or production migration in this delivery.
ENTRYPOINT: existing SanadApp/core, command/SQL gates and patient dossier workspace; inspect owned files and targeted tests before each task.
STOP CONDITION: committed candidate source in both repositories; end-to-end synthetic patient/doctor evidence for all implemented workflows; honest 20-feature status; visual comparison and complete Desktop screenshots/video. Real activation remains gated.

## Binding user decisions
- All ages have all patient features. Guardians and trusted people are independent identities with explicitly verified relationships and scoped grants; no assumed legal age cutoff and no automatic journal/treatment access.
- Copilot interface/drafts/privacy controls are included, but responses and inference integration are OFF until local setup is ready. Remove live scripted answers; do not simulate thinking, response delivery or AI availability.
- Explicit opt-in encrypted offline drafts, including writing and original voice; local unlock and clear controls; reconnect NEVER sends automatically.
- Build across C:\MindCare\mindcare-website and C:\MindCare\alexa-v8-final. G: and absent C:\MindCare\Final mindcare are outside scope.
- Real patient activation gated. Current Neon is aws-eu-central-1 and synthetic-only; never put real patient text/audio/images there. No .env or ProgramData reads; no secrets at terminal; no new permanent accounts/databases.
- Images 1–2 are primary visual targets; remaining references guide forms, emotion controls, exercises and factual progress. User requests screen-by-screen/frame-state fidelity, not an invented replacement theme. Keep lavender identity, light/night, FR/AR/EN and RTL.

## Experience and acceptance by feature
01 Recovery Time Machine: actual combined history; compare two equal 7/30/90-day windows, no fabricated improvements.
02 Pattern Detective: descriptive pair comparisons after >=14 paired days; show period/count/missingness; no diagnosis, causality or medication-efficacy claim.
03 Living Treatment Journey: published doctor revisions/reviews plus distinct patient reports/questions; patient cannot alter treatment.
04 Life Events Radar: private dated categorized events, mood associations, explicit sharing.
05 Consultation Memory Bridge: structured preparation, exact selected revisions, preview, clinic receipt/review without auto-record insertion.
06 Trigger Atlas: user-created typed nodes/edges and accessible outline editing; no generated interpretations.
07 Missions: clinician purpose/instructions/duration, published version, patient completion/reflection, independent clinician review.
08 Support Circle: contact/invitation/relationship, authenticated recipient, granular grants/revocation; verified guardian cases for minors.
09 Report Studio: personal vs clinician audience, exact sources, immutable snapshot/download, approval before official record.
10 Copilot: complete UI and private drafts; answers deliberately deferred, server rejects direct attempts, no external calls.
11 Journal: free/guided text, original voice, optional images, tags/emotion, search, revision-specific sharing.
12 Voice to Doctor: record/play/draft/explicit send, authentic technical delivery and human read/reply; no automatic transcription.
13 Meaningful Moments: patient-defined collection and retrospective.
14 Constellation: deterministic accessible SVG layout from actual milestones/completions, no health score/ranking.
15 Unsent Letter: private draft/saved letter with optional explicit sharing, never automatic delivery.
16 Care Rooms: six purposeful room templates (sleep, conversation, appointment, stressful day, thoughts, routine), real steps/reflections/resume.
17 Continuity Inbox: genuine published messages/assignments/preparation/reviews/care-plan updates, explicit attention states.
18 Small Victories: patient-defined achievements, optionally linked to actual activity; no pressure/streaks.
19 Difficult Moment Navigator: deterministic approved resources/own coping/support/emergency paths; safety before any future AI, no invented numbers or monitoring promise.
20 Care Blueprint: patient-owned goals/preferences/helpful/difficult/support information with separately published doctor facts.

## Design and navigation
Four tabs Accueil / Parcours / Studio / Cabinet plus quick add, profile/support settings and persistent help. URLs/back/dirty guards retained. Use image 1 glass material, stronger greeting typography, 3 compact factual measures, layered violet feature and task rows; image 2 informs imagery/density. Do not reproduce phone hardware or fictitious streak/score data. Other screens use focused writing, chronological layouts, maps and drawers rather than repeating grids.
Latin font: locally hosted Manrope Variable, OFL; Arabic existing Noto Sans Arabic. Body16px weight450–500; metadata >=13px; headings30–32px mobile at650–700. Native variable weights only. Motion uses installed Motion and shared160/240/360ms tokens, restrained springs, chart/map transitions and actual success feedback; reduced motion has no spatial/ambient movement. Root owns global CSS, shell, home, route changes and shared typography.

## Shared backend and interface contract
See MASTER-CONTRACT.md. Preserve existing save/share/version/idempotency semantics and SQL authority. New record families share foundations: personalEvent covers events/moments/victories/milestones; letter reuses writing; report derives only authorized selected revisions. Authority kinds cannot be patient-saved. Schema changes forward-only and represented in clinical ADR/schema before new clinical migrations. Bootstrap plus cursor-based reads: default25/max50; no eager whole-journal fetches. Export is separate.
Media: authenticated routes/private storage, no public URLs; max10MB/file, original voice <=5min, max4 images/entry, image type/dimension validation and EXIF removal. No cloud transcription. Store blobs outside public; only isolated synthetic storage used now.
Offline: Web Crypto AES-256-GCM, fresh96-bit nonce per object, PBKDF2-SHA256600000 with random128-bit salt and separate >=12-character local passphrase. Account/draft/version bound as additional data. Encrypted IndexedDB only; key lives unlocked in memory, idle lock5min and logout clear by default. Max64MB vault; retain draft on quota/conflict/unlock failure. Offline shell/chunks are public and cacheable; private HTML/API/audio never enter service-worker cache. Wrong passphrase/tamper fail closed; forgotten phrase cannot recover unsynced drafts. User reviews before online save/send.

## Clinical integration
Add Aftercare tab to existing patient dossier, loaded on demand via audited DbPort RPCs. Clinician assigns, reviews, replies and publishes; reception cannot read clinical content/risk indicators. Reuse communication approval/idempotence/audit foundations with a protected Aftercare channel, not social delivery. Explicit human acceptance only before official record inclusion. Envelope authentication is server-to-server; source/binding/roles verified, never taken from payload. Duplicate/out-of-order/stopped/revoked revisions remain safe; technical delivery never means doctor read. No installed app replacement; no clinic DB access for testing. New source tested only against a verified disposable synthetic DB.

## Tasks / ownership
- Root: persisted plan/contract/ledger, shell/home/reference CSS/font assets, master feature UI and factual visualizations, integration, all browser proofs and final review.
- Portal backend implementer: commands, SQL005+, bounded reads, media routes/storage, support/principal/consent permissions, authenticated bridge endpoints, disabled copilot API, backend/integration tests. No CSS/core/shell edits and no live DB.
- Clinic implementer: selected clinic repo Aftercare ADR/schema/migration/services/doctor workspace/authenticated transport/tests only. No other clinic domains, fr.ts, installed app, .env or live DB.
- Vault/media capture implementer: browser vault, draft controls, voice/image capture components and tests; pure interfaces below, no backend/schema/CSS edits.
Tasks end with scoped tests and review. Root coordinates shared interfaces; agents do not commit other agents' files or switch branches.

## Verification and delivery
Real isolated PostgreSQL auth/RLS/revision/grant tests; real two-app patient -> explicit share/send -> clinician review/reply -> patient receipt; guardian/recipient/reception denials and source withdrawal; media tampering/direct access/abort; offline reopen/lock/wrong phrase/quota/conflict/clear with plaintext-canary inspection. Verify inference is never called. Run targeted lint/types and production builds; complete-browser patient flows and all feature screens in FR/AR/EN, light/night,360/390/430/768/1440, keyboard/reduced motion and real MediaRecorder playback. Screenshots/frame states and motion video saved in a NEW Desktop gallery; preserve prior galleries. Per-feature COMPLETE/PARTIAL/BLOCKED/NOT STARTED, never visual-only completion; feature10 answers explicitly deferred. Physical device/legal/content/Algeria hosting/real activation remain separate qualification gates.
