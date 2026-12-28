/* Expenses, an event, a sub-warehouse and a season: opened to edit and saved untouched. */
module.exports = async X => { const { O, B, T, ck, ev, wait, fill, noop, change, start, exps, state } = X;
  await O({ action: 'expSave', id: 'Xe1001', kind: 'record', location: 'ev_n', date: '2026-12-20', desc: 'Hall rent', cur: 'INR', amt: 4000, category: 'Shipping', notes: 'paid at the door', forEmail: '*general', receipts: [], payTo: {}, payType: 'Cash' });
  await O({ action: 'expSave', id: 'Xe1002', kind: 'reimburse', location: 'ev_n', date: '2026-12-21', desc: 'Taxi', cur: 'INR', amt: 700, category: 'Shipping', receipts: [], method: 'Cash', payTo: { name: 'Uma', phone: '+91 91111 11111' }, contactPhone: '+91 91111 11111', reimbCur: 'EUR' });
  await O({ action: 'saveHolder', newHolderId: 'hd_a0000001', regionId: 'rg_d', name: 'Uma Devi Dasi', phone: '+91 91111 11111' });
  await O({ action: 'placeMetaSet', kind: 'events', id: 'ev_n', from: '2026-12-10', to: '2026-12-12' });
  await start();
  const O1 = { 'Expense Edit': () => expensesModal('Xe1001'), 'Reimbursement Edit': () => expensesModal('Xe1002'), 'Event Edit': () => { goTo('event', 'ev_n'); eventModal('ev_n'); }, 'Sub-Warehouse Edit': () => { goTo('region', 'rg_d'); holderEditModal('hd_a0000001'); }, 'Season Edit': () => seasonEditModal(STATE.activeSeason) };
  const open = n => async () => { await ev(O1[n]); await wait(1200); };
  for (const n of Object.keys(O1)) { try { await noop(n, open(n)); } catch (e) { ck(T + n, false, String(e.message).slice(0, 300)); await ev(() => closeModal()); } }
  const w = (await exps()).find(x => x.id === 'Xe1001'), n0 = (await exps()).length, d = await change('Expense Edit, the amount', open('Expense Edit'), async () => { const id = await ev(() => { const i = [...document.querySelectorAll('#modal input')].find(i => i.value === '4000'); i.id = i.id || 'zz'; return i.id; }); await fill('#' + id, '4500'); }), x = (await exps()).find(x => x.id === 'Xe1001');
  ck(T + 'Expense: the same one, only the amount changed', x.amt === 4500 && ['date', 'desc', 'notes', 'category', 'payType', 'kind', 'cur', 'forName', 'ts', 'location'].every(k => x[k] === w[k]) && (await exps()).length === n0, [d, w, x]);
};
