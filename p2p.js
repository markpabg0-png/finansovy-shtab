'use strict';

const p2pField = name => document.getElementById('p2p' + name);
const rubCents = amount => Math.round((amount + Number.EPSILON) * 100);
const signedRub = amount => (amount > 0 ? '+' : '') + money(amount);
const decimal = (n, digits) => n.toLocaleString('ru-RU', {maximumFractionDigits: digits});

function quoteP2P(capital, buy, sell, fee, currency) {
  if (![capital, buy, sell, fee].every(Number.isFinite) ||
      Math.min(capital, buy, sell) <= 0 || fee < 0 ||
      !['USDT', 'RUB'].includes(currency)) return null;
  const quantity = capital / buy;
  const available = quantity - (currency === 'USDT' ? fee : 0);
  if (available <= 0) return null;
  const rubFee = currency === 'RUB' ? fee : 0;
  const feeCents = rubCents(currency === 'USDT' ? fee * sell : fee);
  const grossCents = rubCents(quantity * sell - capital);
  const netCents = rubCents(available * sell - capital - rubFee);
  if (![feeCents, grossCents, netCents, rubCents(capital)].every(Number.isSafeInteger)) return null;
  const breakRate = (capital + rubFee) / available;
  const breakCents = Math.ceil(breakRate * 100 - Number.EPSILON * breakRate * 100);
  if (!Number.isSafeInteger(breakCents)) return null;
  return {capital, buy, sell, fee, currency, quantity, feeRub: feeCents / 100,
          gross: grossCents / 100, net: netCents / 100, roi: netCents / capital,
          breakEven: breakCents / 100};
}

function p2pBalance(entries) {
  const expenses = new Map(entries.filter(e => e.type === 'expense').map(e => [e.id, e]));
  let cents = 0;
  for (const trade of entries.filter(e => e.type === 'p2p')) {
    cents += rubCents(trade.amount);
    const expense = expenses.get(trade.feeExpenseId);
    if (expense) cents += rubCents(Math.min(expense.amount, trade.deal.feeRub));
  }
  return cents / 100;
}

function readQuote() {
  const values = ['Capital', 'Buy', 'Sell', 'Fee'].map(key => p2pField(key).valueAsNumber);
  return quoteP2P(...values, p2pField('Currency').value);
}

function feeExpenses(entries, q) {
  if (!q || !q.feeRub) return [];
  const linked = new Set(entries.filter(e => e.type === 'p2p').map(e => e.feeExpenseId));
  return entries.filter(e => e.type === 'expense' && !linked.has(e.id) &&
    rubCents(e.amount) === rubCents(q.feeRub));
}

function previewP2P() {
  const q = readQuote();
  const values = q ? [signedRub(q.net), decimal(q.quantity, 8), signedRub(q.gross),
    decimal(q.roi, 2) + '%', money(q.breakEven)] : Array(5).fill('—');
  ['Net', 'Qty', 'Gross', 'Roi', 'Break'].forEach((key, i) => { p2pField(key).textContent = values[i]; });
  p2pField('Commit').disabled = !q;
  const link = p2pField('Link'), old = link.value;
  const candidates = feeExpenses(data.entries, q);
  link.replaceChildren(new Option('Учесть комиссию в сделке', ''));
  for (const e of candidates) link.add(new Option(e.date + ' · ' + (e.note || e.category) + ' · ' + money(e.amount), e.id));
  if (candidates.some(e => e.id === old)) link.value = old;
  p2pField('LinkField').classList.toggle('hidden', !candidates.length);
  p2pField('Status').textContent = !q && p2pField('Capital').value && p2pField('Buy').value && p2pField('Sell').value ?
    'Проверь суммы и курсы. Комиссия в USDT должна быть меньше купленного количества.' : '';
}

function renderP2P() {
  previewP2P();
  const month = p2pField('Month').value;
  const trades = data.entries.filter(e => e.type === 'p2p' && e.date.slice(0, 7) === month).reverse();
  const net = trades.reduce((sum, e) => sum + rubCents(e.amount), 0);
  const fees = trades.reduce((sum, e) => sum + rubCents(e.deal.feeRub), 0);
  p2pField('Summary').textContent = trades.length ?
    'Итого ' + signedRub(net / 100) + ' · комиссии ' + money(fees / 100) : 'За этот месяц сделок нет';
  const list = p2pField('History');
  list.replaceChildren();
  for (const e of trades) {
    const row = document.createElement('div'), title = document.createElement('b');
    const details = document.createElement('div'), remove = document.createElement('button');
    row.className = 'item';
    title.textContent = e.date + ' · ' + signedRub(e.amount);
    details.textContent = money(e.deal.capital) + ' · курсы ' + decimal(e.deal.buy, 8) + ' → ' +
      decimal(e.deal.sell, 8) + ' · комиссия ' + decimal(e.deal.fee, 8) + ' ' + e.deal.currency;
    remove.textContent = 'Удалить';
    remove.className = 'danger';
    remove.onclick = () => deleteEntry(e.id);
    row.append(title, details, remove);
    list.append(row);
  }
}

function initP2P() {
  const form = p2pField('Form');
  p2pField('Month').value = new Date().toLocaleDateString('sv-SE').slice(0, 7);
  p2pField('Month').onchange = renderP2P;
  form.oninput = previewP2P;
  for (const button of form.querySelectorAll('[data-sell-step]')) {
    button.onclick = () => {
      const rate = p2pField('Sell');
      const current = rate.valueAsNumber || p2pField('Buy').valueAsNumber;
      const next = current + Number(button.dataset.sellStep);
      if (Number.isFinite(next) && next > 0) {
        rate.value = String(Number(next.toFixed(8)));
        previewP2P();
      } else rate.focus();
    };
  }
  form.onsubmit = event => {
    event.preventDefault();
    const q = readQuote();
    if (!q) return;
    if (!confirm('Записать завершённую сделку? Результат: ' + signedRub(q.net))) return;
    const feeExpenseId = p2pField('Link').value;
    const latest = localStorage.getItem(STORAGE_KEY);
    if (latest) data = JSON.parse(latest);
    if (feeExpenseId && !feeExpenses(data.entries, q).some(e => e.id === feeExpenseId)) {
      render();
      p2pField('Status').textContent = 'Выбранный расход изменился. Проверь комиссию перед сохранением.';
      return;
    }
    const date = new Date().toLocaleDateString('sv-SE');
    const entry = {id: makeId(), type: 'p2p', date, amount: q.net, deal: q, feeExpenseId};
    data.entries.push(entry);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
    catch {
      data.entries.pop();
      p2pField('Status').textContent = 'Не удалось сохранить сделку на устройстве.';
      return;
    }
    form.reset();
    p2pField('Month').value = date.slice(0, 7);
    render();
    p2pField('Status').textContent = 'Сделка записана. Результат: ' + signedRub(q.net);
  };
}
