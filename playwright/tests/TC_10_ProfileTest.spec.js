// @ts-check
const { test, expect } = require('@playwright/test');
const LoginPage = require('../pages/LoginPage');
const ProfilePage = require('../pages/ProfilePage');
const PreAppDashboardPage = require('../pages/PreAppDashboardPage');
const { signUpVerifiedAccount } = require('../utils/authHelper');

/**
 * Applicant profile (/profile and its edit pages), against the live site.
 *
 * Signs in once (beforeAll) to TEST_EMAIL / TEST_PASSWORD, an existing account. Without
 * them it creates its own account and starts one application on it (the profile is fully
 * editable with exactly one application in progress). Serial.
 *
 * To keep that shared account intact:
 *  - Fields the application relies on (legal name, birthday, phone) are opened, checked
 *    and cancelled; their validation is checked on an empty Save, which
 *    captureFieldValidations refuses to let through (it throws if the page moves on).
 *    Birthday is also saved once, one day off, and the original put back straight after.
 *  - Low-impact fields are saved: preferred first name (set, then cleared again),
 *    pronouns and gender identity.
 *
 * POM: every element comes from ProfilePage (its selectors, locator methods and
 * read-back methods); this spec has no locators of its own.
 */
test.describe('Profile Page Tests', () => {
    test.describe.configure({ mode: 'serial', timeout: 120000 });

    /** The account's email: TEST_EMAIL, or the account created in beforeAll. */
    let email = process.env.TEST_EMAIL || '';

    /** @type {import('@playwright/test').BrowserContext} */
    let context;
    /** @type {import('@playwright/test').Page} */
    let page;
    /** @type {ProfilePage} */
    let profilePage;

    test.beforeAll(async ({ browser }, testInfo) => {
        testInfo.setTimeout(180000);
        context = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
        page = await context.newPage();
        if (process.env.TEST_EMAIL && process.env.TEST_PASSWORD) {
            await new LoginPage(page).login(process.env.TEST_EMAIL, process.env.TEST_PASSWORD);
        } else {
            testInfo.setTimeout(420000);
            ({ email } = await signUpVerifiedAccount(page, { mode: 'online', degreeType: 'pursue' }));
            await new PreAppDashboardPage(page).startApplication();
        }
        profilePage = new ProfilePage(page);
    });

    test.afterAll(async () => {
        await context?.close();
    });

    const freshPage = () => profilePage.navigateToProfile();

    /**
     * The profile's birthday text ("May 06, 2002") in readBirthdayForm's form
     * ({ month: 'May', day: '6', year: '2002' }).
     * @param {string} text
     */
    const birthdayParts = (text) => {
        const [month, day, year] = text.replace(',', '').split(' ');
        return { month, day: String(Number(day)), year };
    };

    test('Profile menu "Edit profile" opens the profile', { tag: '@regression' }, async () => {
        await profilePage.openProfileFromDashboard();
    });

    test('One in-progress application: every field is editable, email is not', { tag: '@regression' }, async () => {
        // TEST_EMAIL's account has exactly one in-progress application. With none, nothing
        // is editable; with several, legal name and birthday are read-only.
        await freshPage();
        expect(await profilePage.getEditableFields()).toEqual(ProfilePage.expectedEditableFields(1));
        expect(await profilePage.isContactEmailEditable()).toBe(false);
    });

    test('Profile shows the account and its details', { tag: ['@smoke', '@regression'] }, async () => {
        await freshPage();
        const profile = await profilePage.readProfile();
        expect(profile.contactEmail).toBe(email);
        // "Welcome, <name>": the preferred first name when one is set, otherwise the legal first
        // name, followed by the last name.
        const lastName = profile.legalName.split(' ').slice(-1)[0];
        expect(profile.welcomeName).toBe(profile.preferredFirstName ? `${profile.preferredFirstName} ${lastName}` : profile.legalName);
        expect(profile.applicationId).toMatch(/^\d+$/);
        expect(profile.birthday).toMatch(/^[A-Z][a-z]+ \d{1,2}, \d{4}$/);
        expect(profile.phoneNumber).toMatch(/^\+\d+ \(\d{3}\) \d{3}-\d{4}$/);
        expect(await profilePage.validateEmail(email)).toBe(true);
    });

    test('Legal name editor shows the current name; Cancel keeps it', { tag: '@regression' }, async () => {
        await freshPage();
        const before = await profilePage.readProfile();
        await profilePage.openEditor('legalName');
        const form = await profilePage.readLegalNameForm();
        expect([form.firstName, form.middleName, form.lastName].filter(Boolean).join(' ')).toBe(before.legalName);
        await profilePage.cancel();
        expect((await profilePage.readProfile()).legalName).toBe(before.legalName);
    });

    test('Legal name: empty Save shows field validations', { tag: '@regression' }, async () => {
        await freshPage();
        await profilePage.openEditor('legalName');
        await profilePage.clearLegalName();
        const errors = await profilePage.captureSaveValidations('Profile legal name');
        expect(errors.length).toBeGreaterThan(0);
        await profilePage.cancel();
    });

    test('Preferred first name can be set and cleared', { tag: '@regression' }, async () => {
        await freshPage();
        // The account is shared between runs: always clear the name again, even if a check
        // fails, so the next run starts without one.
        try {
            await profilePage.updatePreferredFirstName('Q');
            const set = await profilePage.readProfile();
            expect(set.preferredFirstName).toBe('Q');
            expect(set.welcomeName).toBe(`Q ${set.legalName.split(' ').slice(-1)[0]}`);
        } finally {
            await freshPage();
            await profilePage.updatePreferredFirstName('');
        }
        const cleared = await profilePage.readProfile();
        expect(cleared.preferredFirstName).toBe('');
        expect(cleared.welcomeName).toBe(cleared.legalName);
    });

    test('Birthday editor shows the current birthday; Cancel keeps it; a changed birthday is saved and stays after a reload', async () => {
        await freshPage();
        const original = birthdayParts((await profilePage.readProfile()).birthday);
        await profilePage.openEditor('birthday');
        expect(await profilePage.readBirthdayForm(), 'editor shows the current birthday').toEqual(original);
        await profilePage.cancel();
        expect(birthdayParts((await profilePage.readProfile()).birthday), 'birthday kept after Cancel').toEqual(original);

        // One day later (earlier at a month's end), so the applicant's age barely moves.
        const day = Number(original.day);
        const changed = { ...original, day: String(day < 28 ? day + 1 : day - 1) };
        try {
            await profilePage.updateBirthday(changed);
            expect(birthdayParts((await profilePage.readProfile()).birthday), 'profile after Save').toEqual(changed);

            await page.reload();
            await profilePage.verifyPageLoaded();
            expect(birthdayParts((await profilePage.readProfile()).birthday), 'profile after a reload').toEqual(changed);
            await profilePage.openEditor('birthday');
            expect(await profilePage.readBirthdayForm(), 'editor after a reload').toEqual(changed);
            await profilePage.cancel();
        } finally {
            // Put the original birthday back: the application's questions depend on the age.
            await freshPage();
            if (JSON.stringify(birthdayParts((await profilePage.readProfile()).birthday)) !== JSON.stringify(original)) {
                await profilePage.updateBirthday(original);
            }
        }
        expect(birthdayParts((await profilePage.readProfile()).birthday), 'original birthday restored').toEqual(original);
    });

    test('Pronouns: options and saving a choice', async () => {
        await freshPage();
        await profilePage.openEditor('pronouns');
        expect(await profilePage.getRadioOptions(profilePage.selectors.pronounsGroup)).toEqual(['He/Him', 'She/Her', 'They/Them']);
        await profilePage.cancel();
        await profilePage.selectPronouns('They/Them');
        expect((await profilePage.readProfile()).pronouns).toBe('They/Them');
    });

    test('Gender identity: options and saving a choice', async () => {
        await freshPage();
        await profilePage.openEditor('genderIdentity');
        expect(await profilePage.getRadioOptions(profilePage.selectors.genderGroup))
            .toEqual(['Female', 'Male', 'Nonbinary', 'Identity not listed', 'Prefer not to disclose']);
        await profilePage.cancel();
        await profilePage.selectGender('Prefer not to disclose');
        expect((await profilePage.readProfile()).genderIdentity).toBe('Prefer not to disclose');
    });

    test('Phone editor shows the current number and answers; the country code list can be searched; empty Save shows field validations; Cancel keeps them', { tag: '@regression' }, async () => {
        await freshPage();
        const before = await profilePage.readProfile();
        await profilePage.openEditor('phoneNumber');
        const form = await profilePage.readPhoneForm();
        expect(form.country, 'country on the country code button').toBeTruthy();
        expect(`${form.countryCode} (${form.phone.slice(0, 3)}) ${form.phone.slice(3, 6)}-${form.phone.slice(6)}`).toBe(before.phoneNumber);
        expect(form.sms).toBe(before.smsPreference);
        expect(form.isMobile).toMatch(/^(Yes|No)$/);

        // Country code: a list of countries with their calling codes, filtered by the search box.
        const all = await profilePage.getCountryCodeOptions();
        expect(all.length, 'countries listed').toBeGreaterThan(100);
        expect(all).toContain('United States +1');
        for (const option of all) expect(option, 'each option is "<country> +<code>"').toMatch(/^.+ \+\d+$/);
        expect(await profilePage.getCountryCodeOptions('India')).toContain('India +91');
        await profilePage.selectCountryCode('India');
        expect((await profilePage.readPhoneForm()).countryCode).toBe('+91');

        await profilePage.clearPhone();
        const errors = await profilePage.captureSaveValidations('Profile phone');
        expect(errors.length, 'validations on an empty Save').toBeGreaterThan(0);
        await profilePage.cancel();

        const after = await profilePage.readProfile();
        expect(after.phoneNumber, 'phone kept after Cancel').toBe(before.phoneNumber);
        expect(after.smsPreference, 'SMS preference kept after Cancel').toBe(before.smsPreference);
    });

    test('Return to dashboard', async () => {
        await freshPage();
        await profilePage.returnToDashboard();
    });
});
