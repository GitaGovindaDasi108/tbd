/* b748: Reconcile first shows its parts. Tests of the whole flow press All Together at once, as a person would:
   await page.addInitScript(require('./rcall.js')) */
module.exports = () => { const go = () => { const b = document.querySelector('#modal [data-rcpart="all"]'); if (b) b.click(); };
  new MutationObserver(go).observe(document, { childList: true, subtree: true }); };
