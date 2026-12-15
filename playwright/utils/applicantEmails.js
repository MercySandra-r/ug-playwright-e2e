// @ts-check
const { inboxForEmail, getInboxes, gmailFor } = require('./inboxes');

/**
 * Emails ASU sends to applicants, read from the test inbox (all suite addresses are
 * plus-tags of it). Read-only.
 *
 * Submission confirmation, as received 2026-12-10: from "Arizona State University Admission
 * Services <admissions@asu.edu>", HTML only, the same text for every applicant (no name,
 * application ID or program), usually within minutes of Submit.
 */
const SUBMISSION_CONFIRMATION = {
    from: 'admissions@asu.edu',
    subject: 'ASU Undergraduate Admission Application Submission Confirmation',
    /** Sentences the body always contains. */
    text: [
        'Thank you for submitting an application to Arizona State University',
        'We will consider your application for admission as soon as we receive all of the required items.',
        'You will receive information containing your personal ASURITE UserID and activation code',
        'asu.edu/findmyrep',
    ],
};

/**
 * Wait for the submission confirmation email sent to `email`.
 * @param {string} email - the applicant's address
 * @param {{ since?: Date, timeoutMs?: number }} [opts] - since: only an email received after
 *   this (for an application submitted in this run); without it, one received at any time.
 */
async function waitForSubmissionConfirmation(email, opts = {}) {
    const gmail = await gmailFor(inboxForEmail(email) || getInboxes()[0]);
    return gmail.waitForEmail({
        toAddress: email,
        fromContains: SUBMISSION_CONFIRMATION.from,
        subjectContains: `"${SUBMISSION_CONFIRMATION.subject}"`,
        since: opts.since,
        timeoutMs: opts.timeoutMs ?? 60000,
    });
}

module.exports = { SUBMISSION_CONFIRMATION, waitForSubmissionConfirmation };
