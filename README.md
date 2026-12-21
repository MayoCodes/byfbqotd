# Friprep — Cloudflare Pages

The question bank is now static. There is no Google Sheets API, service account, secret environment variable, serverless function, or database request for the question bank. The timed challenge's Google sign-in and live leaderboard still use Firebase and remain subject to its free quotas.

## Deploy on Cloudflare Pages

1. Push all current repo changes to GitHub. Keep the repo private if you want the raw question source private.
2. In Cloudflare, choose Workers & Pages → Create application → Pages → Connect to Git (or Import an existing Git repository).
3. Connect GitHub and select byfbqotd.
4. Set project name friprep, framework None, build command `node build.cjs`, build output `public`, and leave root directory blank. Choose the production branch you use (normally main).
5. Save and deploy. No environment variables or paid plan are needed for this static question-bank build.
6. Add your actual production hostname (for example friprep.pages.dev) in Firebase Authentication → Settings → Authorized domains so Google sign-in works on the new host.

Vercel is optional; vercel.json remains compatible with the same static build. Cloudflare's unlimited static requests do not make Firebase's separate live leaderboard unlimited.

## Add or update questions

The source is `data/questions.csv`. Only its header row is currently provided: no questions have been invented or manually copied from the inaccessible Google Sheet.

To transfer your existing questions once, open the original Google Sheet and download the selected question tab as CSV (File → Download → Comma-separated values). Replace data/questions.csv with that file and push to GitHub. You can then edit that CSV in Excel/LibreOffice or replace it through GitHub's upload-file interface. Each push automatically rebuilds the connected Cloudflare Pages site. There is no live Google Sheets synchronization in this version; changes must reach the CSV in the repo to deploy.

Headers: Question, optional Passage, A, B, C, D, Answer. Optional: ID, Title, Explanation, Subject, Topic, Difficulty, Published. Common aliases such as Question text, Option A, Correct answer, and Skill are supported. Answer keys can be A–D, 1–4, or exact choice text. Missing answer keys are not guessed. Incomplete/duplicate questions are skipped and reported. Published=false/no/0/draft rows are excluded. If the downloaded sheet has a different layout, map its headers in lib/question-bank.cjs.

The build converts the CSV into public/question-bank.json. Only question fields needed by the site are published; unrelated/private columns, the source CSV, and repo files are not copied into public/. Visitors can read and copy all published questions, choices, answer keys, and explanations. The original repo/source file remains private only if your GitHub repo is private.

The page checks the deployed JSON every five minutes while open. Updating the CSV triggers a site build, rather than a per-visitor API/database call. Cloudflare Pages Free still has build/file limits (currently 500 builds per month); static asset requests are free and unlimited under its published plan terms.

## Firebase timed challenge

Keep the public firebaseConfig object in assets/firebase-config.js set to your project. Enable Google sign-in, authorize your Pages hostname, and publish the included firestore.rules in Firebase Console. No Cloud Functions or Blaze plan is needed. Existing internal collection names and attempt keys are preserved so the Friprep rename does not reset attempts or erase results.

Rules enforce the fixed 70-second deadline and leaderboard timestamps. Browser tab/screenshot enforcement remains best effort; websites cannot reliably prevent screenshots or prove a participant stayed on the page. A different Google account can obtain another attempt.

## Local verification

```sh
node build.cjs
node --test tests/question-bank.test.cjs
node scripts/preview.cjs
```

Open http://127.0.0.1:4180/question-bank. No npm dependencies are needed.

## Capture directly from CookSAT

The updated Chrome extension in `/Users/rayanhossain/Downloads/cooksat-capture 3/chrome` can publish batches to this repo. Its `START-HERE.md` explains creating a GitHub fine-grained token for this one repo (Contents: Read and write), then connecting owner MayoCodes, repo byfbqotd, branch main.

Capturing only queues a reviewed question locally. Publishing writes one commit for up to 25 questions and their figures, which triggers the connected Cloudflare Pages build. JSON source files live under data/captures/, image sources under data/capture-assets/. The build automatically merges these with data/questions.csv; capture IDs update the matching entry. Untimed practice supports captured multiple-choice questions, student-produced numeric responses, and referenced PNG figures/tables. Extracted LaTeX remains text; a full math-typesetting engine is not included.

Keep tokens in the extension, never in this website, its public files, or the repo. The source repo can stay private, while the chosen question text, answers, explanations, and images are published as static files. GitHub API and Cloudflare build quotas still apply to publishing; there are no per-visitor capture API calls or database costs for reading the bank. A commit receipt does not prove a successful Cloudflare deployment—check its dashboard.

Run `node --test tests/question-bank.test.cjs tests/capture-import.test.cjs` to check the build importer. No real captures have been published by this coding session.

## Question bank filters

The question bank uses bundled HeroUI React select components, styled to match Friprep. Run `npm ci` once before `npm run build` (or `node build.cjs`). Vercel and Cloudflare install dependencies from `package-lock.json`; the existing build command and `public` output directory still work. No new environment variables are needed.

Filters include section, domain, skill, difficulty, practice status, answer format, and difficulty order. Section changes clear domain and skill; domain changes clear skill. Captures retain `domain`, `skill`, and `subskill` as separate public question fields. CSV sources may also provide these columns; older Topic-only sources still work as skills. Missing metadata is never invented.

Question progress and bookmarks are stored only in the browser on this device (`friprep-bank-progress`), without a database or added API calls. Practice status filters use that local history. The responsive filter panel can collapse on mobile. Published questions are not modified by practicing or saving.

## Manual Vercel publishing

Automatic Vercel deployments are disabled for all Git branches with `git.deploymentEnabled: false` in `vercel.json`. Capture and publish questions to GitHub as often as needed; those pushes do not automatically rebuild the Vercel site.

When a batch is finished:

1. Open the **byfbsat** project in Vercel.
2. Open **Deployments → Create Deployment**.
3. Enter `main` as the Git reference and create the deployment. This uses the latest questions committed to GitHub.
4. Wait for Ready, then refresh `/question-bank`.

Create a new deployment from `main`; redeploying an older deployment can rebuild its older commit and omit newer questions. The existing deployment limit must reset before another manual deployment can succeed.

This setting applies to Vercel. Cloudflare's connected build trigger is managed separately in its dashboard.

## Math question formatting

The question bank bundles KaTeX and its fonts locally during the build. Captured inline/display TeX is rendered in questions, choices, and explanations; native MathML is converted by Friprep Capture 2.2.0. Diagrams and graphs still use the captured image assets. No external rendering service, API key, or runtime CDN request is required. Upload math captures normally and create a manual deployment from `main` when ready.

### Professional math typography and diagrams

Math question text uses a textbook serif face. KaTeX supplies the italic variable alphabet, upright operators/numerals, stacked fractions, superscripts/subscripts, radicals, sums, and matrices. Equations remain structured and accessible via MathML. Graphs remain full-size diagram images, with a direct original-image link for zooming. The graph data and original image bytes are not changed.

## Text-based equation capture (Capture 2.5.1)

New captures store equations as TeX text, rendered with local KaTeX. MathQuill selectable TeX, supported MathQuill fraction/power/subscript/root DOM, and MathML are read directly from the displayed question. Only actual diagrams, graphs, and tables are screenshots. If an equation has no readable semantic source, capture pauses without replacing the saved question; there is no equation screenshot fallback.

Reload the existing unpacked extension (do not remove it), then auto-capture the math set again. Extraction revision 6 refreshes earlier math captures instead of skipping them as already published. The same question IDs replace previous records, so this does not create duplicates. Publish all when the capture finishes and create one manual deployment from main. The stored GitHub token and existing queue are retained.

Legacy captures that contain only equation PNGs keep their existing display until replaced by a text capture. Image pixels cannot restore the original TeX reliably. English captures remain deduplicated and do not need recapturing.

## Accounts and classroom dashboard

Google sign-in, teacher classrooms, assignments, cloud practice, and grades are implemented. Follow [the account setup guide](docs/ACCOUNTS-SETUP.md) before inviting students. The new Firestore rules must be published in your Firebase project; Vercel deployment alone does not publish them.

The Friprep star mark is a local SVG. The legacy fries.svg asset also serves the star for older pages. The daily focus calendar replaces the decorative countdown graphic; students and teachers can label individual days. Teachers can build assignments directly from question-bank selection mode, with full question previews and a classroom publish form. Publish the updated Firestore rules to enable private planner syncing.

Classroom assignments open at `/assignment`, with the supplied split-pane test layout, an optional fixed deadline, and private teacher activity reports. Publish the latest complete Firestore rules before deploying the assignment update.

### Desmos calculator

The question bank and assignment screen share a Desmos panel. It docks beside the page on desktop and below it on smaller screens. Use **Float** or drag the title bar to move it, and drag the edge or corner to resize it. Arrow keys also work on the labeled move and resize controls. Closing and reopening the panel retains the graph for the current page.

Set `DESMOS_API_KEY` in the deployment environment before building. For local builds, put `DESMOS_API_KEY=your_key_here` in the ignored `.env.desmos` file. The build writes the key to the public browser configuration because the [Desmos embed](https://www.desmos.com/api/v1.12/docs/index.html#api-keys) loads with a browser API key. Use a key appropriate for the deployment; trial keys show a Desmos trial banner. The calculator is loaded only when opened.

After submitting an assignment, students see their percentage, correct/incorrect/unanswered counts, answer comparisons, and the source explanations. Submitted work opens directly in this review screen on later visits. Scores use the saved submission and current answer key; this feedback does not overwrite teacher-posted grades.

The main URL now opens My study space: Google sign-in for guests and the saved dashboard for signed-in accounts. `/dashboard` remains available, and the daily challenge is at `/daily-challenge` (source: `daily-challenge.html`). Assignment headers use separate grid tracks and adapt to the available space when Desmos is docked.

### Practice tests

Open a **completed CookSAT test review**, reload the existing Friprep Capture extension, and choose its **Tests** tab. Capture all four modules or one named module. Capture uses the visible review dialogs, leaves CookSAT answers and scores untouched, and can resume from its saved queue. **Publish all** writes test questions under `data/test-captures/`; then deploy `main` manually. The public **Tests** page enables a module once all its questions are published, and enables a whole test once all four modules are ready.

Test attempts have separate module timers, local answer checkpoints, locked completed modules, and an end-of-test percentage with explanations. They reuse the assignment screen and do not require new Firebase rules. Practice percentages are not scaled SAT scores. Only publish question content you have permission to share.


### Classroom practice-test reports

Completed practice-test results include a **Choose a classroom** action. Sharing is explicit and stores one immutable report per attempt, student, and classroom in `friprepClassrooms/{classId}/practiceReports/{uid}_{attemptId}`. Sending the same attempt again is idempotent. Joining additional classrooms records a private membership index under `friprepUsers/{uid}/classrooms`; existing students’ current classroom works without migration. Students can switch classrooms or join another from their study space.

Classroom insights combine submitted assignment sessions and explicitly shared practice reports. Scores are recalculated from the published question bank, grouped by domain, skill, and subskill. Time averages exclude missing recordings; unanswered scored questions remain in accuracy. Practice activity is recorded on the device, not a proctored score. Older finished attempts cannot recover activity timelines that were not saved; their existing timing remains usable. Only the student and the teacher can read shared reports. Deploy `firestore.rules` along with this feature; no Functions, billing upgrade, or composite Firestore index is required.

### Daily question rotation

`/daily-challenge` now loads `/api/daily`. A stable shuffled pool of 476 eligible Hard English bank questions is stored in `data/daily-pool.json`. Everyone receives the same question for the current Eastern calendar day; the selection advances automatically at midnight, including daylight-saving changes. It does not require a scheduled deployment. The pool rotates across reading and grammar skills, excludes prompts over 280 words and questions dependent on underlining or figures, and uses the bank's existing formatter. Math and easier English questions are not eligible.

Each Google account gets a separate 70-second, server-timed attempt and leaderboard for each day under `byfbEnglishDailyChallenges/{day}/...`. The original `bears-v1` and earlier mixed-subject daily history remain preserved in their original namespaces. Firebase checks the daily answer key against the read-only `byfbDailyConfig/english-hard-v1` pool. The pool and Firebase rules were initialized with this change. `node scripts/seed-daily-pool.cjs` uses the existing Firebase CLI login to initialize a new environment and refuses to replace an existing sequence. Keep the pool order stable so bank uploads or redeployments do not change the current question or reset attempts. The snapshot can be deliberately migrated later when adding or retiring bank question IDs.

The Vercel function includes the built question-bank JSON; `npm run build` must run before deployment. Automatic Git deployments remain disabled. Deploy `main` manually from Vercel when ready.

### Assignment recipients and previous completions

In question-bank selection mode, choose a classroom and either the whole classroom or up to 100 specific students. Review & assign preserves those recipients. Whole-class assignments also include future members; targeted assignments appear only for their recipients in the student dashboard, and Firebase denies unselected students access to an assignment session. Legacy assignments retain whole-class behavior.

The Previously completed filter uses checked cloud-saved bank responses and answered questions in submitted assignments or voluntarily shared practice-test reports. Bookmarks, blank/skipped answers and unfinished assignment sessions are excluded. Preview a question to see which selected students completed it. Counts deduplicate repeated attempts per student. A built question-identities.json links test capture IDs to their original source question IDs when the same question is also in the bank.

A private friprepUsers/{uid}/history/questions index makes repeat checks inexpensive. Existing accounts are backfilled from saved progress on their first lookup; subsequent progress snapshots maintain the compact index. History refresh also reloads the classroom roster. Only the student and teacher can read the index. Device-only or unshared practice cannot contribute to teacher history. Deploy firestore.rules with this feature; the rules were published during implementation.

### Custom 1600-scale practice score

Full four-module practice-test results now show a **custom practice score** along with separate Reading and Writing and Math scores. Each section starts at 800. Every incorrect or unanswered Hard question deducts 10 points; Medium/Easy questions deduct 20. Each section is bounded to 200–800 and the combined score to 400–1600. All imported questions count. The raw accuracy and question review remain visible. A total is withheld for incomplete tests, missing answer keys/questions, duplicate question IDs within a section, or missed questions with unknown difficulty. Single modules retain their accuracy without projecting a full-test total.

This is the site owner's custom points system, not an official SAT score or a calibrated prediction. Research checked College Board's [scoring explanation](https://satsuite.collegeboard.org/scores/what-scores-mean/how-scores-calculated), [assessment framework](https://satsuite.collegeboard.org/media/pdf/assessment-framework-for-digital-sat-suite.pdf), and [technical manual](https://research.collegeboard.org/media/pdf/Digital%20SAT%20Suite%20of%20Assessments%20Technical%20Manual-FINAL.pdf): official digital SAT scoring uses calibrated item statistics and multistage adaptive testing, and excludes pretest items. The copied test data does not contain the calibration or pretest identifiers needed to reproduce that process. No Firebase schema changes are needed for this results-screen calculation.

### Reading highlights

Reading questions in the question bank and test/assignment runner always allow selecting passage or prompt text to open yellow, blue, pink, underline, and remove controls. Selecting text alone does not create or save an annotation; choose a color or underline to apply it. The trash button clears annotations for the current question. Highlights are saved locally on the same browser/device, separately from answers and grades. Question-bank annotations are scoped to the signed-in account (or guest); test annotations are scoped to the attempt. They do not sync through Firebase. Updated question text discards outdated ranges. Icons are vendored Lucide assets with their license in `assets/icons/lucide/LICENSE`.

Teachers can open **Assigned practice sets** in a selected classroom to preview every question (including formatted math, answer choices, and optional answer/explanation) or choose **Try practice set**. Teacher practice uses the original question order and timing without creating a student submission or grade. In Assignment activity, each question number also opens the exact question from the selected student session.

Teacher question previews hide the answer and explanation until **Show answer & explanation** is switched on. Moving to another question resets it to hidden.

Trig prompt repairs are documented in `docs/trig-repair-audit.json`: each replacement records the original text, restored formula, and verbatim evidence from the capture’s saved explanation. The build also removes the scraped zero/official-answer suffix from student-produced prompts, including prompts ending in instructions or unit notes; grading keys and genuine diagrams are preserved.

### Restored reading underlines

`data/reading-underlines.json` records 144 spans across all 141 current questions whose prompts refer to underlining (113 bank questions and 28 practice-test questions). These spans were inferred from each correct answer and saved explanation at the owner’s request; they are not presented as source-verified original boundaries. The record retains the rationale for review. The build attaches only the passage/phrase metadata needed for display and validates exact, unique text matches. The shared formatter renders the spans in the question bank, teacher previews, assignments, test-taking screens, and results. Permanent question underlines are independent of personal highlighting.

Teacher Classroom insights includes a **Practice test scores** table for voluntarily shared attempts. It recalculates the same custom 400–1600 total and 200–800 section scores from saved answers, module numbers, question difficulties, and the current test catalog; existing compatible shared reports need no migration or resending. Student/source filters also filter this table. Individual modules, changed question sets, or missing grading metadata do not produce a fabricated full-test score. No additional Firebase fields or rules are required.

Numeric answer checking accepts any one comma-, semicolon-, or “or”-separated answer-key alternative, including equivalent fractions/decimals and explicitly listed rounded forms. Proper thousands-grouped numbers remain single values. Saved checked numeric question-bank progress is re-evaluated when the bank loads or account progress syncs; changed correctness is saved with the original answer and bookmark retained. Assignment/test reviews and classroom practice scores use the same checker.

The numeric-answer regression suite audits every current open-response capture, each listed alternative, and numeric examples documented in explanations. Separate fixtures verify that a single root/intercept satisfies “one possible” questions, while sign restrictions and questions asking for a sum remain enforced. Question-bank feedback explicitly labels alternatives “Accepted answers (any one).”

Exponent-scope corrections are recorded in `docs/exponent-repair-audit.json`, with before/after text, saved explanation evidence, and any equivalence-based reconstruction noted separately. They cover grouped exponent shifts, negative variable exponents, fractional powers, and the reported missing domain inequalities. Genuine additive constants remain at baseline.

Practice Test 9 has a full stored-content/rendering audit in `docs/test9-format-audit.json`, with exact repairs and provenance in `docs/test9-format-repairs.json`. All 98 questions were exercised in the real test UI on desktop and at 390px mobile width; all 10 visual assets were inspected. One source-scope question remains flagged: Math Module 1 Q18 distractors B/D. Their captured forms were preserved because the correct-answer explanation does not establish their original exponent grouping and the original full review is Plus-locked. Shared English rendering preserves poem lines and paired-text headings; table choices have a readable maximum display height.

### Beta access and full membership

The shared beta code is `SAT2027` (`SHARED_BETA_CODE` in `assets/membership-model.js`). Any verified Google user can enter it once to claim limited access: Tests 4–9 and up to 20 hard questions per subcategory. The claim is stored at `friprepBetaClaims/{uid}` with the code hash; no `friprepBetaCodes` document is needed for the shared code. Users without full access see a sticky bottom-right button that links to `/billing`.

Students need one of two access levels once membership is on:

- **Beta access** uses a one-use teacher invitation code. It unlocks Practice Tests 4–9 (full tests and single modules) and up to 20 hard questions from each subject/domain/skill group in the question bank. The beta question set is fixed at build time from `data/beta-question-ids.json`; refreshing or changing the URL does not expand it.
- **Full access** costs US$10.99 per month through Stripe Checkout. It unlocks the complete question bank and every practice test.
- The teacher account and teacher-generated guest test links stay free.

The server checks access for `/api/content`, `/api/daily`, and `/api/billing`. Question text is no longer published as a static file: `node build.cjs` writes the full bank and test questions to the gitignored `private-data/` folder, and `vercel.json` rewrites `/question-bank.json` and `/practice-test-questions.json` to `/api/content`.

Deployment steps:

For the complete Stripe dashboard steps, required values, and test checklist, see [docs/STRIPE-SETUP.md](docs/STRIPE-SETUP.md).

1. Deploy Firestore rules: `firebase deploy --only firestore:rules` (project `friprep`). The new `friprepAppConfig`, `friprepBilling`, `friprepBetaCodes`, and `friprepBetaClaims` rules must exist first, or the site cannot read its access settings.
2. Add the Vercel environment variables from `.env.example`: `APP_URL`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID` (a US$10.99 monthly recurring price), `STRIPE_WEBHOOK_SECRET`, and one Firebase server credential method.
3. Add a Stripe webhook to `https://<site>/api/stripe-webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.*`, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, and `customer.deleted`.
4. Membership is on when the `friprepAppConfig/membership` document is missing or has `enabled: true`. To keep the site open while Stripe is not ready, create `friprepAppConfig/membership` with `{ enabled: false }`.

Teachers generate beta codes from **Beta invitations** in the teacher dashboard. Students redeem a code at `/billing`. Signed-out visitors and students without access see `/billing` (Choose your access).

The remaining eleven practice tests have a desktop audit in `docs/practice-tests-format-audit.json`: every one of their 1,078 questions was visited in the actual test UI, with no math-rendering, asset, reference, underline/list, or desktop-width failures after the verified repairs. Corrections and five additional source-dependent distractor flags are recorded in `docs/remaining-test-format-repairs.json`. Together with Test 9, six questions have preserved, unconfirmed distractor details; correct responses are supported by the saved solutions. The mobile pass was stopped at the owner’s request.
