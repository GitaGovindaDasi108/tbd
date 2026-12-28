/* A transfer between shelves, its shipping cost with it. */
module.exports = async X => { const { O, B, C, T, ck, fill, val, edit, noop, change, start, log, exps, state } = X;
  await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: 'ev_n', bookId: B, qty: 12 }, { from: 'wh_d', to: 'ev_n', bookId: C, qty: 7 }], note: 'by car', movePrefix: 'Mtx' });
  await O({ action: 'expSave', id: 'Xtx001', kind: 'record', location: 'rg_d', date: '2026-12-20', desc: 'Petrol for the car', cur: 'INR', amt: 450, category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'tx', src: 'm:Mtx' } });
  const id = (await log()).find(e => e.action === 'transferMulti').id; await start();
  const open = () => edit(id), inp = b => `#xfBody .xf-in[data-book="${b}"]`;
  await open(); ck(T + 'transfer Edit: filled in as entered', await val(inp(B)) === '12' && await val(inp(C)) === '7' && Number(await val('#xfShipAmt')) === 450 && await X.ev(() => [...document.querySelectorAll('#modal input, #modal textarea')].some(i => i.value === 'by car')), [await val(inp(B)), await val(inp(C)), await val('#xfShipAmt')]);
  await X.ev(() => closeModal());
  await noop('Transfer Edit', open);
  const d = await change('Transfer Edit, one count', open, () => fill(inp(B), '10')); let st = await state(), mv = st.stockMoves.filter(m => /^Mtx/.test(m.id));
  ck(T + 'transfer Edit: only that count changed, on the same record', mv.length === 2 && mv.find(m => m.bookId === B).qty === 10 && mv.find(m => m.bookId === C).qty === 7 && !d.some(k => /new _stockmoves|gone/.test(k)), [d, mv]);
  let e = (await exps()).filter(x => (x.bookLink || {}).src === 'm:Mtx'); ck(T + 'transfer Edit: its cost and its words stay', e.length === 1 && e[0].id === 'Xtx001' && e[0].desc === 'Petrol for the car' && e[0].amt === 450, e);
  const d2 = await change('Transfer Edit, the cost', open, () => fill('#xfShipAmt', '500')); e = (await exps()).filter(x => (x.bookLink || {}).src === 'm:Mtx');
  ck(T + 'transfer Edit: only the cost changed', e.length === 1 && e[0].amt === 500 && e[0].id === 'Xtx001' && !d2.some(k => /_stock|_inv/.test(k)), [d2, e]);
};
