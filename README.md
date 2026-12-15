# ASU Undergraduate Application – Automated Tests

End-to-end tests for ASU's undergraduate application site (QA: `https://apply-qa.apps.asu.edu`),
written with [Playwright](https://playwright.dev) in JavaScript. The suite was migrated from an
earlier Selenium/Java framework and rebuilt around the current site.

Everything lives in the `playwright/` folder.

## What is covered

The suite has 303 tests in 31 spec files (`playwright/tests/`), numbered in the order of the
application.

| Spec | Area | Tests |
|---|---|---|
| TC_01 | Landing page and footer links | 5 |
| TC_02 | Email-verified sign-up | 1 |
| TC_03 | Sign-in and forgot password | 11 |
| TC_04 | Pre-application dashboard | 9 |
| TC_05 | My information | 17 |
| TC_06 | My ASU program | 13 |
| TC_07 | My schools (up to ten high schools and ten colleges) | 12 |
| TC_08 | My high school grades | 18 |
| TC_09 | Arizona residency, including 10 applicant scenarios | 44 |
| TC_10 | Profile | 12 |
| TC_11 | Review, including the Submit validations (certification, payment option, fee waiver choice and signature) | 17 |
| TC_12 | Post-submission dashboard ("Next steps") | 12 |
| TC_13 | Preview of the submitted application, including the downloaded PDF | 17 |
| TC_14–TC_24 | End-to-end flows F1–F11 (the flows of the automation flows workbook; F1 also checks the submission confirmation email) | 71 |
| TC_25 | End-to-end flow F12: Nursing RN/BSN with a backup program | 8 |
| TC_26 | Flow F13, ASU Local: filtered programs, Pay later only, a second application | 5 |
| TC_27 | Flow F14, Starbucks: the Starbucks link `/?partner=SCAP`, a Starbucks application, then a non-Starbucks second application | 6 |
| TC_28 | Flow F15, Need help per application type (online, in person, ASU Local, SCAP) and the error pages (500, 404) | 9 |
| TC_29 | Flow F16, multiple applications on one account until no start date is left (degree; NDG / VUS) | 2 |
| TC_30 | Flow F17, multiple applications: prefill (My information, Arizona residency) and profile editing | 5 |
| TC_31 | Flow F18, Kaplan: account made on the landing page (email only), fee waived, grades not necessary, two applications | 10 |

The end-to-end flows F1–F18 are defined in [`playwright/docs/E2E_FLOWS.md`](playwright/docs/E2E_FLOWS.md):
each one is a different kind of applicant (or account) taken through the whole application and
submitted. F1–F11 come from the automation flows workbook; F12–F18 were added after it. Spec files
carry the flow number after the TC number (e.g. `TC_31_F18_Kaplan_…`).

| Flow | Applicant |
|---|---|
| F1 | In person, over 24, U.S. citizen, spouse/dependent of a service member, future graduate, OOS, ABOR fee waiver |
| F2 | ASU Local (`/?asulocal=`), under 18, active duty, partner benefits, HiSet, Arizona, fee waived |
| F3 | Tempe, 18–24, permanent resident, veteran, past graduate, OOS, Tempe fee waiver |
| F4 | Online, 18–24, permanent resident, Armed Forces Reserve, Nursing RN/BSN with a backup, HiSet, OOS |
| F5 | Prop 308: in person, DACA, no military status, future graduate of an Arizona high school |
| F6 | Online, 18, non-resident (JN visa), past graduate; grades and residency are not needed |
| F7 | Duplicate application: the SSN of a submitted application entered from Review; the error on Review and My program, cleared by a new SSN |
| F8 | Nondegree, online, U.S. citizen with an Arizona address, future graduate; grades not needed, OOS |
| F9 | Nondegree, in person, J-1 non-resident, past graduate; grades and residency not needed |
| F10 | Visiting student, online, DACA, past graduate; grades not needed, Prop 308 residency |
| F11 | Visiting student, in person, U.S. citizen, future graduate; grades not needed, Arizona residency |
| F12 | Online, Nursing RN/BSN, which asks for a backup program |
| F13 | ASU Local (`/?asulocal=`): programs filtered to the ASU Local sites, Pay later only, then a second application |
| F14 | Starbucks link `/?partner=SCAP` (preselects Online, pursue a degree and the SCAP benefit), Starbucks partner (verified partner number), fee waived; a second application with a bachelor's degree loses the benefit and pays |
| F15 | Need help per application type (online, in person, ASU Local, SCAP) and the error pages (500, 404, another applicant's application) |
| F16 | Multiple applications on one account until no start date is left (degree; nondegree / visiting) |
| F17 | Multiple applications: prefill (My information, Arizona residency) and profile editing by number of applications |
| F18 | Kaplan (`/?org=kaplaninc`): account made on the landing page with the email only, Education benefits No, grades not necessary, fee waived, two applications |

## Tools

- **Playwright** (`@playwright/test`) on Node.js: test runner, browsers, reports and trace viewer
- **Page Object Model**: one class per page of the application in `playwright/pages/`; specs use
  those classes and contain no locators of their own
- **Gmail API** (`googleapis`): reads the emails sent to the test accounts: the sign-up,
  sign-in and password-reset codes from the ASU sign-in service, and the submission
  confirmation from ASU Admission Services
- **PDF text reader** (`utils/pdfText.js`, built on Node's zlib, no extra package): reads the
  text of the PDF that Preview downloads
- **TypeScript compiler** in check mode: type-checks the JavaScript (`checkJs`, strict)
- **dotenv**: settings and test accounts from `playwright/.env`
- **ExcelJS**: keeps a spreadsheet of the accounts the suite creates

## Getting started

Requires Node.js 18 or later.

```bash
cd playwright
npm install
npx playwright install
```

Then create `playwright/.env` from `.env.example` and set up the test inbox (next section).

## Test accounts and email verification

Sign-in goes through ASU's sign-in service (`login.asu.edu`), which only accepts verified email
addresses. The suite creates its own accounts:

1. It signs up with a new address on the test inbox, using plus-tags:
   `ugnaaqaautomation+asuqa0001@gmail.com`, `+asuqa0002`, and so on. All of them arrive in the
   one inbox.
2. It reads the verification code from that inbox through the Gmail API and enters it.
3. It carries on into the application with a verified account.

Signing in to an existing account can also ask for a code by email (seen from 2026-12-14). The
sign-in reads that code from the inbox the same way and enters it. If an earlier code is still
pending, the sign-in service refuses with "another email verification request is already in
progress"; the test then fails with that message. Wait about ten minutes and run it again.

The test inbox is `ugnaaqaautomation@gmail.com`, which is whitelisted on the sign-in service, so
accounts can be created without a limit. To set it up on a new machine:

1. Put the Google OAuth client file in `playwright/credentials/credentials.json`.
2. In `playwright/.env`, set `GMAIL_TEST_ADDRESS=ugnaaqaautomation@gmail.com`.
3. Run any test that signs up (for example TC_02). The first time, a Google consent screen
   opens: sign in as the test inbox and allow access (read, plus send when the Slack summary
   is set up; see [Slack run summary](#slack-run-summary)). The access token is saved in
   `playwright/credentials/gmail-token.json`.

Full details: [`playwright/docs/EMAIL_VERIFICATION_SETUP.md`](playwright/docs/EMAIL_VERIFICATION_SETUP.md).

The `credentials/` folder, `.env` and `state/` are git-ignored and must never be committed.

### Reusing accounts

Each page suite can sign in to an existing account parked on its step instead of creating a
new one: set its `*_TEST_EMAIL` / `*_TEST_PASSWORD` pair in `.env` (listed in `.env.example`).
Without them, the suite creates a fresh account.

Tests that save a step use up the account for that step. With a reused account they run on a
second account from a pool of parked accounts (`playwright/state/account-pool.json`), and pass it
on to the next step's suite. When the pool is empty, a fresh account is created.

Every account the suite creates is listed in `playwright/artifacts/accounts/accounts.xlsx`
(email, creation time, the test that created it, application IDs, whether each application was
submitted, notes; no passwords). Accounts from before 2026-11-25 show "Not recorded" for the
test and the submission.

## Running the tests

From `playwright/`:

```bash
npx playwright test --project=chromium                                 # everything, on Chrome
npx playwright test tests/TC_03_LogInTest.spec.js --project=chromium   # one file
npx playwright test -g "Forgot Password" --project=chromium            # tests whose title matches
npx playwright test --project=chromium --ui                            # interactive UI mode
npx playwright show-report reports/html-report                        # open the last default report
npx tsc --noEmit -p .                                                  # type-check (keep at 0 errors)
```

Tests are normally run on Chromium; other browsers are configured in `playwright.config.js` but
not used day to day.

### Test sets (smoke, regression, full)

Tests carry Playwright tags, so a quick set can be run without the whole suite:

| Set | Command | Tests | What it covers |
|---|---|---|---|
| Smoke | `npm run test:smoke` | 9 (`@smoke`) | Landing page, sign-up, sign-in validation, pre-application dashboard, My information, Profile, Next steps, Preview and the Kaplan landing page: the site is up and an applicant can get started. About 1 minute. |
| Regression | `npm run test:regression` | 114 (`@regression`) | Smoke, the quick checks on every page from sign-in to Preview, and one complete flow (F1) through to submission. |
| Full | `npm run test:full` | all 303 | Everything, including the long tests (10 schools and colleges, the residency scenarios, multiple applications, every end-to-end flow). |

Smoke tests are also tagged `@regression`. Any tag can be run directly, for example
`npx playwright test --project=chromium --grep @smoke`. To add a test to a set, give it a tag:
`test('title', { tag: '@regression' }, async () => { ... })`.

Failed tests are retried up to 3 times. Screenshots, traces and videos of failures go to
`playwright/test-results/`.

### Reports

Every run writes two HTML reports to `playwright/reports/`:

| Report | Open | What it shows |
|---|---|---|
| Default (Playwright) | `npx playwright show-report reports/html-report` | Every test with its steps, errors, screenshots, traces and videos |
| Test Run Summary | `reports/test-run-summary/test-run-summary.html` (open in a browser) | One page for the whole run: pass rate, failed and flaky tests first with their errors and failure screenshots, tests that did not run because an earlier test in their spec failed (counted against the pass rate; tests skipped on purpose are not), pages and end-to-end flows grouped by spec, test notes (e.g. application IDs), the slowest tests, filters and search |

The Test Run Summary is written by `utils/reporters/testRunSummaryReporter.js` (registered in
`playwright.config.js`); its data is also saved as `reports/test-run-summary/run-data.json`.
Passing `--reporter` on the command line replaces the configured reporters, so neither HTML
report is written for that run.

### Slack run summary

After every run, a short summary is posted to the team's Slack channel: the result, pass rate,
duration, browsers, site, and the failed or flaky tests with their first error line and how
many later tests each failure stopped from running. The Test Run Summary page is attached. It is sent by `utils/reporters/slackReporter.js` (registered in
`playwright.config.js`), and a Slack error never fails the run.

When tests fail, each failed test's trace is attached as well (for example
`TC_14_F1-<test title>-chromium-trace.zip`). Download it from Slack, then drop it on
https://trace.playwright.dev (the file stays in the browser) or run
`npx playwright show-trace <file>` to replay the test step by step with screenshots, network
calls and errors. Up to 15 MB of traces are attached (`TRACE_LIMIT_MB` in `.env` changes this;
an email can't exceed 25 MB). Any left out are named in the message and are in
`playwright/reports/test-run-summary/data/` on the machine that ran the tests. Traces are only
recorded for tests that fail and are retried, so a run with retries turned off has none.

It is sent by email, so no Slack app is needed:

1. In Slack, open the channel's settings, then **Integrations → Send emails to this channel**,
   and copy the channel's email address.
2. In `playwright/.env`, set `SLACK_CHANNEL_EMAIL=<that address>`.
3. The summary is emailed from the test inbox, so its Gmail token needs read **and** send
   permission. With `SLACK_CHANNEL_EMAIL` set, the first Gmail consent asks for both. If the
   token was created earlier with read-only access, delete
   `playwright/credentials/gmail-token.json` and run a test that signs up (for example TC_02),
   then sign in as the test inbox and allow both.

Set `SLACK_NOTIFY=off` in `.env` to stop posting without removing the address (for example
while debugging a single test). An incoming webhook (`SLACK_WEBHOOK_URL`) or a bot token
(`SLACK_BOT_TOKEN` and `SLACK_CHANNEL`) can be used instead of the email address.

### Settings that change what runs

| Setting (`.env`) | Effect |
|---|---|
| `REVIEW_ALLOW_SUBMIT=1` | TC_11's last test really submits the application. Submission cannot be undone. |
| `STARBUCKS_PARTNER_NUMBER`, `STARBUCKS_FIRST_NAME`, `STARBUCKS_LAST_NAME` | Optional. The Starbucks flows (F14 TC_27, the SCAP part of F15 TC_28) use the QA test partner in `utils/partnerTestData.js`; set these only to use a different partner number and name. |
| `TEST_SSN` | Used only by the duplicate-application flow F7 (TC_20, `npm run test:dup-identity`): it must be the SSN of the application already submitted in QA. Other U.S. citizen applicants get a made-up number from a range that is never issued. |
| `SUBMITTED_TEST_EMAIL` / `_PASSWORD` | An account with a submitted application for TC_12 and TC_13 (TC_13 also downloads its PDF). Without it they create and submit one. |
| `FORGOT_PASSWORD_TEST_EMAIL` | A spare account for the password-reset test. Without it the test creates one. |

The end-to-end flows (TC_14 onwards) always submit their application, with a new name each run.
F1 (TC_14) then waits up to 2.5 minutes for the submission confirmation email in the test inbox.

## Project layout

```
playwright/
  tests/        specs (TC_NN_*.spec.js)
  pages/        page objects, one per page of the application
  utils/        sign-up, account pool, application journey, Gmail inbox and applicant emails,
                PDF text, logging, report (reporters/), helpers
  docs/         flow definitions and inbox setup
  credentials/  Google OAuth client and token (git-ignored)
  state/        address counter and account pool (git-ignored)
  artifacts/    accounts spreadsheet, debug screenshots, one-off run output (git-ignored)
```

`utils/applicationJourney.js` takes a new applicant through the steps before the one a suite
tests, with configurable answers (age, citizenship, military status, high school, study mode and
more), so each suite starts on its own page.
