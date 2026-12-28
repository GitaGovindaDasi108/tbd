/* Add Stock: straight onto the shelf, with its printing and shipping costs. */
module.exports = async X => { const { O, B, C, T, ck, fill, val, edit, noop, change, start, log, exps, state, ev, shot } = X;
  await O({ action: 'adjustStockBulk', location: 'ev_n', items: [{ bookId: B, delta: 30 }, { bookId: C, delta: 5 }], note: 'From the printer', override: true, movePrefix: 'Mad' });
  await O({ action: 'expSave', id: 'Xadp01', kind: 'record', location: 'rg_hq', date: '2026-12-20', desc: 'Offset printing in Delhi', cur: 'INR', amt: 3000, category: 'Printing and shipping', catOther: 'Printing and shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'print', src: 'm:Mad', shares: {} } });
  await O({ action: 'expSave', id: 'Xads01', kind: 'record', location: 'rg_d', date: '2026-12-20', desc: 'Tempo hire', cur: 'INR', amt: 250, category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'print', src: 'm:Mad', ship: 1, shares: {} } });
  const id = (await log()).find(e => e.action === 'adjustStockBulk' && /printer/.test(e.text)).id; await start();
  const open = () => edit(id), inp = b => `#spBody input[data-k="a:${b}"]`, inp2 = b => `#spBody input[data-k="d:${b}"]`;
  await open(); const box = await val(inp(B)) !== null ? inp : inp2;
  ck(T + 'Add Stock Edit: filled in as entered', await val(box(B)) === '30' && await val(box(C)) === '5' && Number(await val('#spBcAmt')) === 3000 && Number(await val('#spShipAmt')) === 250, [await val(box(B)), await val(box(C)), await val('#spBcAmt'), await val('#spShipAmt')]);
  await ev(() => closeModal());
  await noop('Add Stock Edit', open);
  const d = await change('Add Stock Edit, one count', open, () => fill(box(B), '25')); const mv = (await state()).stockMoves.filter(m => /^Mad/.test(m.id)); let e = (await exps()).filter(x => (x.bookLink || {}).src === 'm:Mad');
  ck(T + 'Add Stock Edit: only that count changed, on the same record', mv.length === 2 && mv.find(m => m.bookId === B).qty === 25 && !d.some(k => /new _stockmoves|gone/.test(k)), [d, mv]);
  ck(T + 'Add Stock Edit: its costs stay', e.length === 2 && e.find(x => x.id === 'Xadp01').amt === 3000 && e.find(x => x.id === 'Xads01').desc === 'Tempo hire', e);
  await change('Add Stock Edit, the shipping cost', open, () => fill('#spShipAmt', '275')); e = (await exps()).filter(x => (x.bookLink || {}).src === 'm:Mad');
  ck(T + 'Add Stock Edit: only the shipping cost changed', e.length === 2 && e.find(x => x.id === 'Xads01').amt === 275 && e.find(x => x.id === 'Xadp01').amt === 3000, e);
};
