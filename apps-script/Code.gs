/* ============================================================
   Code.gs — parixit.dev enquiry form → Google Sheet + confirmation mail
   Mechanism copied from yantrashruti (registration_final.html):
   browser POSTs JSON as text/plain, so there is no CORS preflight.

   Before pasting anything into Google, run `node harness.js` in this folder.
   It exercises doPost against shimmed Apps Script globals, so a typo costs a
   second here instead of a save → re-deploy → submit → read-the-logs round trip.

   SETUP (once)
   1. Make a Google Sheet. Extensions → Apps Script.
   2. Paste this as Code.gs. Add an HTML file named exactly "Email"
      and paste apps-script/Email.html into it (the Swiss-style receipt that
      matches the site; the older lime designs are in apps-script/emails/).
   3. Deploy → New deployment → Web app
         Execute as:  Me
         Who has access:  Anyone          <- required, or the browser gets a 401
   4. Copy the /exec URL into ENQUIRY_URL in src/assets/js/site.js, then rebuild.
   5. Open the /exec URL in a browser once — it should print {"ok":true,...}.
   Re-deploy (new version) after every edit, or the old code keeps serving.

   IF THE FORM SAYS "could not be sent": Apps Script → Executions (left sidebar)
   shows the real error of each failed doPost; the site also logs it to the
   browser console as "[enquiry] not sent: …".
   - "No spreadsheet…"              → set SHEET_ID below (standalone script).
   - "permission" / "Authorization" → pick checkSetup in the editor's function menu,
                                      press Run, allow access, then Deploy → Manage
                                      deployments → Edit → Version: New version → Deploy.
   ============================================================ */

var OWNER  = 'parixitc9@gmail.com';
var SHEET  = 'Enquiries';
// Leave empty when the script was created from the Sheet (Extensions → Apps Script).
// If it was created on its own at script.google.com, paste the Sheet's ID here — the long
// part of its URL: docs.google.com/spreadsheets/d/<SHEET_ID>/edit
var SHEET_ID = '';
var FIELDS = ['name', 'business', 'email', 'service', 'budget', 'details'];

function doGet() {
  return json({ ok: true, msg: 'parixit.dev enquiry endpoint is live' });
}

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);

    // honeypot: the "website" input is off-screen, so a human never fills it.
    // Answer ok so the bot moves on, but store nothing and send nothing.
    if (trim(d.website)) return json({ ok: true });

    // trust boundary: the web app is public, so validate before anything is stored or mailed
    if (!trim(d.name) || !trim(d.details)) throw new Error('Name and project details are required');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trim(d.email))) throw new Error('Please enter a valid email');

    // the row is the source of truth — write it first, under a lock so two
    // submissions landing together cannot claim the same row
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      sheet().appendRow([new Date()].concat(FIELDS.map(function (k) { return trim(d[k]).slice(0, 5000); })));
    } finally {
      lock.releaseLock();
    }

    // ponytail: mail failure (quota, bad address) must not fail a saved enquiry,
    // otherwise the visitor retries and you get a duplicate row
    var mailed = true;
    try {
      // one render, two sends — your copy is the same branded email, told apart
      // by its subject and by replying straight back to the visitor
      var html = confirmHtml(d);
      MailApp.sendEmail({
        to: trim(d.email),
        name: 'Parixit',
        replyTo: OWNER,
        subject: 'Got your enquiry — Parixit',
        htmlBody: html
      });
      MailApp.sendEmail({
        to: OWNER,
        replyTo: trim(d.email),
        subject: 'New enquiry — ' + (trim(d.service) || 'General') + ' — ' + trim(d.name),
        htmlBody: html
      });
    } catch (mailErr) {
      mailed = false;
      console.error('mail failed: ' + mailErr);
    }

    return json({ ok: true, mailed: mailed });

  } catch (err) {
    console.error(err);
    return json({ ok: false, error: String(err.message || err) });
  }
}

/* ---- helpers ---- */

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheet() {
  // bound script (made from the Sheet) → getActive(); standalone script → needs SHEET_ID
  var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive();
  if (!ss) throw new Error('No spreadsheet: this script is not attached to a Google Sheet. Set SHEET_ID in Code.gs.');
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Timestamp'].concat(FIELDS));
    sh.setFrozenRows(1);
  }
  return sh;
}

function confirmHtml(d) {
  return fill(HtmlService.createTemplateFromFile('Email').getRawContent(), d);
}

/* {{key}} → escaped value. {{details}} also keeps the visitor's line breaks. */
function fill(tpl, d) {
  var v = { date: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'd MMM yyyy') };
  FIELDS.forEach(function (k) { v[k] = esc(trim(d[k])); });
  v.details = v.details.replace(/\r?\n/g, '<br>'); // textareas submit \r\n
  return tpl.replace(/\{\{(\w+)\}\}/g, function (m, k) { return v[k] == null ? '' : v[k]; });
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

function trim(s) {
  return s == null ? '' : String(s).trim();
}

/* Run this from the editor (function menu → checkSetup → Run) after pasting or editing.
   The first run asks you to allow access to Sheets and Gmail — the web app needs
   that permission to save enquiries. It sends no email; it only opens the sheet
   (creating the "Enquiries" tab if missing) and logs where enquiries will go. */
function checkSetup() {
  test_();
  MailApp.getRemainingDailyQuota(); // makes the permission prompt include "send email as you"
  var sh = sheet();
  console.log('ok — enquiries will be saved to "' + sh.getName() + '" in "' + sh.getParent().getName() + '"');
}

/* Not in the editor's Run menu (names ending in _ are private); checkSetup calls it. */
function test_() {
  var out = fill('<p>{{name}} · {{details}} · {{missing}}</p>', {
    name: '<script>x</script>',
    details: 'line one\nline two',
    email: 'a@b.co'
  });
  if (out.indexOf('<script>') !== -1) throw new Error('esc let a tag through');
  if (out.indexOf('line one<br>line two') === -1) throw new Error('newlines not converted');
  if (out.indexOf('{{missing}}') !== -1) throw new Error('unknown placeholder not blanked');

  // the honeypot guard is "if (trim(d.website))" — these are the two ways it can be wrong
  if (trim(undefined) || trim('   ')) throw new Error('honeypot would reject real visitors');
  if (!trim('http://spam.ru')) throw new Error('honeypot would let a bot through');

  console.log('ok — ' + out);
}
