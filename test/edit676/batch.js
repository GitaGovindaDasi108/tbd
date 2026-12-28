/* Books in transit: from a shelf with two couriers and boxes, and from outside with two couriers. */
module.exports = async X => { const { O, B, C, T, ck, fill, val, noop, change, start, exps, state, ev, wait } = X;
  const parts = [{ carrier: 'Narada Muni Das', phone: '+91 98765 43210', receiver: 'Lila Devi Dasi', receiverPhone: '+48 111 222 333', eta: '2027-01-05', items: { [B]: 20 } }, { carrier: 'Uma', phone: '+91 91111 11111', receiver: 'Radha Devi Dasi', receiverPhone: '+48 222 333 444', eta: '2027-01-08', items: { [C]: 9 } }];
  await O({ action: 'sendShipment', mode: 'devotee', fromRegion: 'rg_d', toRegion: 'rg_p', toLoc: 'wh_p', fromLoc: 'wh_d', shipId: 'sh_loc00001', note: 'two bags', carrier: parts[0].carrier, phone: parts[0].phone, receiver: parts[0].receiver, receiverPhone: parts[0].receiverPhone, eta: parts[0].eta, parts, items: [{ bookId: B, qty: 20, fromLoc: 'wh_d' }, { bookId: C, qty: 9, fromLoc: 'wh_d' }], boxes: [] });
  await O({ action: 'expSave', id: 'Xsh001', kind: 'record', location: 'rg_p', date: '2026-12-20', desc: 'Extra luggage', cur: 'INR', amt: 800, category: 'Shipping', forEmail: '*general', receipts: [], payTo: {}, bookLink: { k: 'ship', sh: 'sh_loc00001' } });
  await O({ action: 'sendShipment', mode: 'devotee', fromRegion: 'OUTSIDE', toRegion: 'rg_d', toLoc: 'wh_d', shipId: 'sh_out00001', origin: 'BBT Mumbai', note: 'new print', carrier: parts[0].carrier, phone: parts[0].phone, receiver: parts[0].receiver, receiverPhone: parts[0].receiverPhone, eta: parts[0].eta, parts, items: [{ bookId: B, qty: 20 }, { bookId: C, qty: 9 }], boxes: [] });
  await start(); const get = async id => (await state()).shipments.find(x => x.shipId === id);
  for (const [id, n, inp] of [['sh_loc00001', 'Batch Edit', b => `#xfBody .xf-in[data-book="${b}"]`], ['sh_out00001', 'Outside batch Edit', b => `#spBody input[data-k="a:${b}"]`]]) {
    const open = async () => { await ev(id => { if (!reshipOpen(id)) shipEditModal(id); }, id); await wait(900); };
    const w = await get(id); await open();
    ck(T + n + ': counts filled in as entered', await val(inp(B)) === '20' && await val(inp(C)) === '9', [await val(inp(B)), await val(inp(C))]); await ev(() => closeModal());
    await noop(n, open);
    const d = await change(n + ', one count', open, async () => { await fill(inp(C), '8'); await X.tap('#modal .m-foot .btn:not(.btn-ghost)'); await wait(300); await fill(`.xf-cp [data-cpb="${C}"]`, '8'); }), x = await get(id);
    ck(T + n + ': the same batch, the count changed', x && x.manifest[C] === 8 && x.manifest[B] === 20 && x.createdAt === w.createdAt && !d.some(k => /gone/.test(k)), [d, x]);
    ck(T + n + ': both couriers and receivers stay', x && x.parts.length === 2 && x.parts[1].id === w.parts[1].id && x.parts[1].carrier === 'Uma' && x.parts[1].receiver === 'Radha Devi Dasi' && x.parts[1].eta === '2027-01-08' && x.parts[1].items[C] === 8 && x.parts[0].receiver === 'Lila Devi Dasi', x && x.parts);
  }
  const e = (await exps()).filter(x => (x.bookLink || {}).sh === 'sh_loc00001'); ck(T + 'batch Edit: its cost stays as it was', e.length === 1 && e[0].desc === 'Extra luggage' && e[0].amt === 800, e);
};
