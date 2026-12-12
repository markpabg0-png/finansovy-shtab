// One delivery total per Moscow date. The financial journal is the only source of truth.
(() => {
  const $ = id => document.getElementById(id);
  const date = $('deliveryDate'), amount = $('deliveryAmount'), form = $('deliveryForm');
  const submit = $('deliverySave'), status = $('deliveryFeedback');
  const isCourier = entry => entry.type === 'income' && entry.source === 'courier';
  const forDay = (entries, d) => entries.find(e => isCourier(e) && e.date === d);
  const signature = entry => entry ? JSON.stringify([entry.id, entry.amount]) : '';
  let today = financeDate(), displayed = '', editing = false, limit = 5;
  date.max = today;
  date.value = today;

  function pretty(d) {
    if (d === today) return 'Сегодня';
    const yesterday = new Date(today + 'T12:00:00Z');
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    if (d === yesterday.toISOString().slice(0, 10)) return 'Вчера';
    return new Date(d + 'T12:00:00').toLocaleDateString('ru-RU', {
      day: 'numeric', month: 'short', year: d.slice(0,4) === today.slice(0,4) ? undefined : 'numeric'
    });
  }

  function orderHistory() {
    const rows = data.entries.filter(e => isCourier(e) && e.date !== date.value)
      .sort((a,b) => b.date.localeCompare(a.date));
    $('deliveryHistory').hidden = !rows.length;
    $('deliveryMore').hidden = rows.length <= limit;
    const container = $('deliveryRows');
    container.replaceChildren();
    for (const entry of rows.slice(0, limit)) {
      const row = document.createElement('button');
      row.type = 'button';
      const when = document.createElement('span'), total = document.createElement('b');
      when.textContent = pretty(entry.date);
      total.textContent = money(entry.amount);
      row.append(when,total);
      row.onclick = () => {
        date.value = entry.date;
        display();
        $('deliverySaved').scrollIntoView({block:'nearest'});
      };
      container.append(row);
    }
  }

  function display(edit = false) {
    const current = forDay(data.entries, date.value);
    displayed = signature(current);
    editing = Boolean(edit && current);
    status.textContent = '';
    $('deliveryDateText').textContent = pretty(date.value);
    form.hidden = Boolean(current && !editing);
    $('deliverySaved').hidden = !form.hidden;
    $('deliveryTotal').textContent = current ? money(current.amount) : '';
    $('deliveryCancel').hidden = !editing;
    amount.value = editing ? String(current.amount).replace('.',',') : '';
    submit.textContent = editing ? 'Сохранить сумму' : 'Добавить на баланс';
    orderHistory();
  }

  function refresh() {
    const day = financeDate();
    const followToday = date.value === today && !editing && !amount.value.trim();
    const rolled = day !== today;
    today = day;
    date.max = day;
    if (rolled && followToday) date.value = day;
    if (signature(forDay(data.entries, date.value)) !== displayed || (rolled && followToday)) display();
    else {
      $('deliveryDateText').textContent = pretty(date.value);
      orderHistory();
    }
  }

  $('deliveryEdit').onclick = () => { display(true); amount.focus(); amount.select(); };
  $('deliveryCancel').onclick = () => display();
  $('deliveryMore').onclick = () => { limit += 10; orderHistory(); };
  date.onchange = () => {
    if (!date.value || date.value > financeDate()) date.value = financeDate();
    display();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (form.hidden || submit.disabled) return;
    const raw = amount.value.trim().replace(/[\s\u00a0]/g,'').replace(',','.');
    const value = Number(raw), day = date.value;
    if (!/^\d+([.]\d{1,2})?$/.test(raw) || !Number.isSafeInteger(Math.round(value * 100)) || value <= 0) {
      status.textContent = 'Введи сумму больше нуля. Можно указать копейки.';
      amount.focus();
      return;
    }
    if (!day || day > financeDate() || !date.checkValidity()) {
      status.textContent = 'Выбери сегодняшний день или прошедшую дату.';
      return;
    }
    const expected = displayed;
    submit.disabled = true;
    function record() {
      const latest = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!Array.isArray(latest?.entries)) throw Error('journal');
      const current = forDay(latest.entries, day);
      if (date.value !== day) return;
      if (signature(current) !== expected) {
        data = latest;
        render();
        document.dispatchEvent(new Event('n7-finance-saved'));
        display();
        status.textContent = 'Запись изменилась в другой вкладке. Проверь сумму.';
        return;
      }
      if (current) current.amount = value;
      else latest.entries.push({id:makeId(),type:'income',source:'courier',date:day,amount:value,note:'Доставки'});
      localStorage.setItem(STORAGE_KEY, JSON.stringify(latest));
      data = latest;
      render();
      document.dispatchEvent(new Event('n7-finance-saved'));
      display();
    }
    try {
      if (navigator.locks) await navigator.locks.request('n7-courier', record);
      else record();
    } catch {
      status.textContent = 'Не удалось сохранить сумму. Проверь историю операций.';
    } finally { submit.disabled = false; }
  };
  document.addEventListener('n7-finance-saved', refresh);
  window.addEventListener('storage', e => { if (e.key === STORAGE_KEY) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden && today !== financeDate()) refresh(); }, 60000);
  display();
})();
