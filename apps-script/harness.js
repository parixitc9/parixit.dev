/* Runs the real Code.gs against shimmed Apps Script globals.
   Beats debugging in the Apps Script editor, where one round trip is
   save → re-deploy → submit the form → read the logs. */
const fs = require('fs');
const assert = require('assert');

const src = fs.readFileSync(__dirname + '/Code.gs', 'utf8');
const template = fs.readFileSync(__dirname + '/Email.html', 'utf8');

let sheets, sent, locks, mailThrows;

function reset() {
  sheets = {};
  sent = [];
  locks = { got: 0, released: 0 };
  mailThrows = false;
}

const SpreadsheetApp = {
  getActive: () => ({
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = {
      rows: [],
      frozen: 0,
      getLastRow() { return this.rows.length; },
      appendRow(r) { this.rows.push(r); return this; },
      setFrozenRows(n) { this.frozen = n; }
    })
  })
};

const LockService = {
  getScriptLock: () => ({
    waitLock: () => { locks.got++; },
    releaseLock: () => { locks.released++; }
  })
};

const MailApp = {
  sendEmail: (o) => {
    if (mailThrows) throw new Error('Service invoked too many times');
    sent.push(o);
  }
};

const HtmlService = { createTemplateFromFile: () => ({ getRawContent: () => template }) };
const Utilities = { formatDate: () => '26 Oct 2026' };
const ContentService = {
  MimeType: { JSON: 'application/json' },
  createTextOutput: (s) => ({ body: s, setMimeType() { return this; } })
};

const api = new Function(
  'SpreadsheetApp', 'LockService', 'MailApp', 'HtmlService', 'Utilities', 'ContentService',
  src + '\nreturn { doPost: doPost, doGet: doGet, test_: test_ };'
)(SpreadsheetApp, LockService, MailApp, HtmlService, Utilities, ContentService);

const post = (payload) => JSON.parse(api.doPost({ postData: { contents: JSON.stringify(payload) } }).body);

const GOOD = {
  name: 'Aarav Mehta',
  email: 'aarav@northwind.co',
  project_type: 'Business Website',
  budget: '\u20B950k\u2013\u20B91L',
  timeline: 'Within 1 month',
  details: 'Line one\r\nLine two <b>bold</b> & "quoted"'
};

/* 1. the function the Apps Script editor runs */
reset();
api.test_();

/* 2. honeypot: bot filled the hidden field */
reset();
let r = post(Object.assign({}, GOOD, { website: 'http://spam.ru' }));
assert.deepStrictEqual(r, { ok: true }, 'bot should get a bland ok');
assert.strictEqual(Object.keys(sheets).length, 0, 'bot must not create the sheet');
assert.strictEqual(sent.length, 0, 'bot must not trigger mail');

/* 3. validation rejects before anything is written */
reset();
assert.strictEqual(post(Object.assign({}, GOOD, { email: 'not-an-email' })).ok, false);
assert.strictEqual(post(Object.assign({}, GOOD, { name: '   ' })).ok, false);
assert.strictEqual(post(Object.assign({}, GOOD, { details: '' })).ok, false);
assert.strictEqual(Object.keys(sheets).length, 0, 'rejected input must not write a row');
assert.strictEqual(sent.length, 0);

/* 4. the happy path */
reset();
r = post(GOOD);
assert.deepStrictEqual(r, { ok: true, mailed: true });

const sh = sheets['Enquiries'];
assert.strictEqual(sh.rows.length, 2, 'expected a header row plus one enquiry');
assert.deepStrictEqual(sh.rows[0], ['Timestamp', 'name', 'email', 'project_type', 'budget', 'timeline', 'details']);
assert.strictEqual(sh.frozen, 1, 'header should be frozen');
assert.ok(sh.rows[1][0] instanceof Date, 'column A must be a real Date, not a string');
assert.strictEqual(sh.rows[1][1], 'Aarav Mehta');
assert.strictEqual(sh.rows[1][6], GOOD.details, 'the sheet stores the raw text, unescaped');
assert.strictEqual(locks.got, 1);
assert.strictEqual(locks.released, 1, 'the lock must be released even on the happy path');

assert.strictEqual(sent.length, 2, 'visitor + owner');
const [visitor, owner] = sent;
assert.strictEqual(visitor.to, GOOD.email);
assert.strictEqual(visitor.replyTo, 'parixitc9@gmail.com');
assert.strictEqual(owner.to, 'parixitc9@gmail.com');
assert.strictEqual(owner.replyTo, GOOD.email, 'replying to your own copy must reach the visitor');
assert.ok(owner.subject.includes('Business Website') && owner.subject.includes('Aarav Mehta'));
assert.strictEqual(visitor.htmlBody, owner.htmlBody, 'one render, two sends');

/* 5. the rendered email */
const html = visitor.htmlBody;
assert.ok(!/\{\{\w+\}\}/.test(html), 'every placeholder must be filled: ' + (html.match(/\{\{\w+\}\}/g) || []));
assert.ok(html.includes('Aarav Mehta') && html.includes('aarav@northwind.co'));
assert.ok(html.includes('Line one<br>Line two'), 'CRLF from the textarea must become one <br>');
assert.ok(!html.includes('\r'), 'no stray carriage return left behind');
assert.ok(html.includes('&lt;b&gt;bold&lt;/b&gt;'), 'visitor HTML must be escaped');
assert.ok(!html.includes('<b>bold</b>'), 'escaping must not be bypassable');
assert.ok(html.includes('&quot;quoted&quot;'));
assert.ok(html.includes('26 Oct 2026'));

/* 6. a mail failure must not lose a saved enquiry */
reset();
mailThrows = true;
r = post(GOOD);
assert.deepStrictEqual(r, { ok: true, mailed: false }, 'visitor still sees success');
assert.strictEqual(sheets['Enquiries'].rows.length, 2, 'the row survives a mail failure');
assert.strictEqual(locks.released, 1);

/* 7. doGet, the deploy sanity check */
reset();
assert.strictEqual(JSON.parse(api.doGet().body).ok, true);

console.log('all checks passed — 7 groups');
