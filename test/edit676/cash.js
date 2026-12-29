/* Gita, 28 Dec 2026, 7:59 PM IST: "you can't edit a cash transfer once initatied." No Edit on it in the Activity Log. */
module.exports = async X => { const { O, B, T, ck, ev, wait, start, log, shot } = X;
  await O({ action: 'sell', saleId: 'csh1', location: 'wh_d', bookId: B, legs: [{ type: 'Cash', cur: 'INR', amt: 900 }] });
  await O({ action: 'cashMove', cashId: 'CMt1', fromAcct: 'wh_d', toAcct: 'BANK', cur: 'INR', amt: 500, note: 'deposit' });
  await O({ action: 'cashPass', items: [{ id: 'CMt2', fromAcct: 'wh_d', toAcct: 'BANK', cur: 'INR', amt: 100 }], note: '' });
  await O({ action: 'cashFloat', loc: 'ev_n', items: [{ cur: 'INR', amt: 40 }] });
  await start(); const L = await log(), can = async a => ev(e => alCanEdit(e), L.find(e => e.action === a));
  ck(T + 'Activity Log: nor on a handover', await ev(() => !alCanEdit({ id: 'h', action: 'handoverCash', locs: ['wh_d'], tgt: { t: '_handovers', k: 'h1' } })));
  for (const a of ['cashMove', 'cashPass', 'cashFloat']) ck(T + 'Activity Log: no Edit on ' + a, L.some(e => e.action === a) && await can(a) === false, L.map(e => [e.action, e.tgt]));
  ck(T + 'Activity Log: Edit is still on an Add Stock and an event', await can('adjustStockBulk') && await can('createEvent'));
  await ev(() => activityModal()); await wait(900); await X.fits('Activity Log'); const n = await ev(() => [...document.querySelectorAll('#modal [data-aledit]')].map(b => b.dataset.aledit));
  ck(T + 'Activity Log: the buttons shown agree', n.length > 0 && !L.filter(e => /^(cash|handover)/.test(e.action)).some(e => n.includes(e.id)), n); await ev(() => closeModal());
};
