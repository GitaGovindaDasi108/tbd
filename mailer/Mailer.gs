/* ============================================================
   Transcendental Book Sales — the notification emails (b385; b472 receipt PDFs)
   ------------------------------------------------------------
   This small script lives in its OWN Apps Script project, in the
   Google account the emails should come from (not the account
   that keeps the spreadsheets). Every minute it collects the
   notification emails the app has waiting and sends them from
   this account, for free (Gmail: 100 people a day).

   Set up once:
   1. Signed in as the sending account, go to script.google.com
      › New project. Delete what is there and paste this file.
   2. Project Settings (⚙️) › Script properties › Add:
        CF_URL     https://tbs-server.gitagovinda.workers.dev/
        CF_SECRET  the same value as CF_SECRET in the main
                   Book Sales script's Script properties
   3. Choose setUp in the function list at the top › Run, and
      allow what Google asks (send email as you, connect to an
      external service). That starts the every-minute timer.
   ============================================================ */

function sendQueuedEmails() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty('CF_URL'), secret = props.getProperty('CF_SECRET');
  if (!url || !secret) throw new Error('Add CF_URL and CF_SECRET in Project Settings › Script properties.');
  var left = MailApp.getRemainingDailyQuota();
  if (left < 1) return;                      // today's allowance is used up; the rest wait until tomorrow
  var resp = UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain', muteHttpExceptions: true,
    payload: JSON.stringify({ action: 'mailTake', secret: secret, max: Math.min(left, 40) }) });
  var d = JSON.parse(resp.getContentText());
  if (!d.ok) throw new Error('The app\'s server said: ' + (d.error || 'refused'));
  (d.result || []).forEach(function (m) {
    // b472: a receipt's PDF is attached (Gita: "The receipt email should contain a PDF of the receipt").
    var mail = { to: m.to, subject: m.subject, body: m.body, name: 'Transcendental Book Sales' };
    try { if (m.pdf && m.pdf.b64) mail.attachments = [Utilities.newBlob(Utilities.base64Decode(m.pdf.b64), 'application/pdf', m.pdf.name || 'Receipt.pdf')]; }
    catch (e) { console.log('receipt PDF for ' + m.to + ': ' + e); }
    try { MailApp.sendEmail(mail); }
    catch (e) { console.log('Could not email ' + m.to + ': ' + e); }
  });
}

/* Run once: starts the every-minute timer (only one, however often it is run). */
function setUp() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'sendQueuedEmails') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('sendQueuedEmails').timeBased().everyMinutes(1).create();
  sendQueuedEmails();
  return 'Set up: emails will go out from this account every minute.';
}
