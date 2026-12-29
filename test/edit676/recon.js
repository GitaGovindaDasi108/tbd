/* Edit reconciliation: the count, its differences and the books sent with it. */
module.exports = async X => { const { O, B, C, T, ck, ev, wait, tap, fill, val, saved, start, exps, state, rows, diff, log, fits, err } = X;
  const inp = b => `#xfBody .xf-in[data-rc][data-book="${b}"]`;
  const on = async n => { const seen = []; for (let i = 0; i < 9; i++) { let l = X.page().locator('#modal .m-foot .btn:not(.btn-ghost)').locator('visible=true').last(); if (!await l.count()) l = X.page().locator('#rcSave').locator('visible=true'); if (!await ev(() => document.querySelector('#overlay').classList.contains('show')) ) return; if (!await l.count()) break; const nm = (await l.innerText()).trim(); if (process.env.LOG) console.log('BTN', nm); if (/^(Done|OK|Close)/i.test(nm)) { await ev(() => closeModal()); return; } seen.push(nm); if (process.env.LOG) console.log(n, nm, JSON.stringify(await ev(() => document.querySelector('#modal').innerText.slice(0, 160))));
      if (await X.page().locator('#modal .rc-steps').count()) { const f = '#modal .rc-steps .rc-step:not([hidden])'; if (i === 1) await fits(n + ', the money page'); }
      await tap(l); await saved(); const e = await err(); if (e) { ck(T + n + ': goes through', false, [nm, e]); return; } }
    ck(T + n + ': comes to its end', false, [seen, await ev(() => document.querySelector('#modal').innerText.slice(0, 900))]); await X.shot('END ' + n); };
  for (const [ev0, how] of [['ev_a', 'travel'], ['ev_b', 'now']]) {
    await O({ action: 'createEvent', eventId: ev0, name: how === 'now' ? 'Jaipur' : 'Agra Ratha-yatra', regionId: 'rg_d' });
    await O({ action: 'transferMulti', moves: [{ from: 'wh_d', to: ev0, bookId: B, qty: 10 }, { from: 'wh_d', to: ev0, bookId: C, qty: 5 }], movePrefix: 'Mev' + how });
    await O({ action: 'closeCount', location: ev0, dest: ev0, counts: { [B]: 9, [C]: 5 }, ids: { [B]: 'rcB' + how, [C]: 'rcC' + how }, note: 'two boxes', minus: true, keep: true });
    if (how === 'travel') await O({ action: 'sendShipment', local: true, mode: 'devotee', fromRegion: 'rg_d', toRegion: 'rg_d', toLoc: 'wh_d', fromLoc: ev0, shipId: 'sh_rc000001', note: 'n', carrier: 'Narada Muni Das', phone: '+91 98765 43210', receiver: 'Lila Devi Dasi', receiverPhone: '+91 98765 43211', eta: '2027-01-05', items: [{ bookId: B, qty: 9, fromLoc: ev0 }, { bookId: C, qty: 5, fromLoc: ev0 }], boxes: [] });
    else await O({ action: 'transferMulti', moves: [{ from: ev0, to: 'wh_d', bookId: B, qty: 9 }, { from: ev0, to: 'wh_d', bookId: C, qty: 5 }], note: 'n', movePrefix: 'Mrc' });
    await start(); const n = 'Edit Reconciliation (' + (how === 'now' ? 'books there now' : 'in transit') + ')';
    const open = async () => { await ev(async l => { closeModal(); goTo('event', l); await reconEditGo(l); }, ev0); await wait(900); };
    const g0 = (await state()).recon.find(r => r.location === ev0 && r.kind === 'book').id; const a = rows(), l0 = (await log()).length; await open();
    ck(T + n + ': the counts and the destination are filled in', await val(inp(B)) === '9' && await val(inp(C)) === '5' && await ev(() => document.querySelector('#modal').innerText.includes('Everything this reconciliation')) , [await val(inp(B)), await val(inp(C)), await ev(() => document.querySelector('#modal') && document.querySelector('#modal').innerText.slice(0, 300)), await ev(() => (document.querySelector('#toast') || {}).innerText)]);
    ck(T + n + ': opening it took nothing back', !diff(a, rows()).length, diff(a, rows()));
    await fits(n); await on(n + ' untouched'); const d0 = diff(a, rows());
    ck(T + n + ', submitted untouched: nothing changed', !d0.length && (await log()).length === l0, [d0, X.sent.slice(-6).map(x => [x[0], x[1]])]);
    await open(); await fill(inp(C), '4'); await fill(inp(B), '11'); await on(n); const st = await state(), rc = st.recon.filter(r => r.location === ev0), bk = rc.filter(r => r.kind === 'book');
    ck(T + n + ': one count, its same difference changed and the new one added', rc.filter(r => r.kind === 'count').length === 1 && bk.length === 2 && bk.find(r => r.bookId === B).id === g0 && bk.find(r => r.bookId === B).counted === 11 && bk.find(r => r.bookId === B).expected === 10 && bk.find(r => r.bookId === C).counted === 4 && bk.find(r => r.bookId === C).expected === 5, rc);
    if (how === 'travel') { const S = st.shipments.filter(x => x.status === 'IN_TRANSIT' && x.shipId !== 'sh_loc00001' && x.shipId !== 'sh_out00001'); ck(T + n + ': the same batch, with the new numbers and its courier', S.length === 1 && S[0].shipId === 'sh_rc000001' && S[0].manifest[B] === 11 && S[0].manifest[C] === 4 && S[0].carrier === 'Narada Muni Das', S); }
    else { const mv = st.stockMoves.filter(m => m.fromLoc === ev0); ck(T + n + ': the same transfer, with the new numbers', mv.length === 2 && mv.every(m => /^Mrc/.test(m.id)) && mv.find(m => m.bookId === B).qty === 11 && mv.find(m => m.bookId === C).qty === 4, mv); }
    const L = await log(); ck(T + n + ': the Activity Log says what changed', L.some(e => /^Edited the reconciliation of .*9 → 11/.test(e.text)), L.slice(0, 4).map(e => e.text));
    /* b703 (Gita, 29 Dec 2026, 11:14 PM IST: "I said all the books where there, the app says there was -1 book"): an extra counted
       before shows as one here (records 10, counted 11), and counting it right settles it, its stock back at 0. */
    await open(); const line = await ev(b => { const i = document.querySelector('#xfBody .xf-in[data-rc][data-book="' + b + '"]').closest('.bulk-row'); return [...i.querySelectorAll('.num')].map(x => x.textContent.trim()); }, B);
    ck(T + n + ', an extra from before: Records is what the records say, and Diff shows the extra', line[0] === '10' && /^\+?1$/.test(line[1]), line); await fits(n + ' extra');
    await fill(inp(B), '10'); await on(n + ' extra settled'); { const s2 = await state(), q = b => (s2.inventory.find(x => x.location === ev0 && x.bookId === b) || {}).qty || 0;
      ck(T + n + ', counted right: no extra left, and the stock is not below 0', !s2.recon.some(r => r.location === ev0 && r.kind === 'book' && r.bookId === B) && q(B) === 0 && q(C) === 1, [q(B), q(C), s2.recon.filter(r => r.location === ev0)]);
      if (how === 'travel') ck(T + n + ', counted right: the batch has 10', s2.shipments.find(x => x.shipId === 'sh_rc000001').manifest[B] === 10); }
  }
  // A warehouse, whose books stay (practice).
  if (process.env.LIVE) return;
  await O({ action: 'closeCount', location: 'wh_d', dest: 'wh_d', counts: { [B]: (await state()).inventory.find(x => x.location === 'wh_d' && x.bookId === B).qty - 1 }, note: 'shelf by shelf', minus: true, keep: true }); await start(); const n = 'Edit Reconciliation (warehouse)', a = rows();
  const open = async () => { await ev(async () => { closeModal(); goTo('region', 'rg_d'); await reconEditGo('wh_d'); }); await wait(900); }; await open(); await fits(n);
  ck(T + n + ': its note is filled in', await ev(() => [...document.querySelectorAll('#modal input, #modal textarea')].some(i => i.value === 'shelf by shelf'))); await on(n + ' untouched'); const d = diff(a, rows()); ck(T + n + ', submitted untouched: nothing changed', !d.length, d);
  await open(); const v = Number(await val(inp(B))); await fill(inp(B), String(v - 1)); await on(n); const d2 = diff(a, rows()); ck(T + n + ': only the count and its difference changed', d2.length === 2 && d2.every(k => /^changed _recon/.test(k)), d2);
};
