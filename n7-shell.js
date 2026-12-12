(() => {
  const $ = id => document.getElementById(id);
  const target = 275000;
  const start = '2026-12-08';
  const end = '2026-12-31';
  const birthday = '2027-01-06';
  const nowInMoscow = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Moscow' });
  let day;
  let concealed = false;

  function displayBalance() {
    const value = concealed ? '•••••' : $('cashBalance').textContent;
    const valueBox = $('homeBalance');
    valueBox.textContent = value;
    valueBox.dataset.size = value.length > 14 ? 'small' : value.length > 10 ? 'medium' : 'large';
    $('balanceVisibility').setAttribute('aria-pressed', String(concealed));
    $('balanceVisibility').setAttribute('aria-label', concealed ? 'Показать баланс' : 'Скрыть баланс');
  }

  $('balanceVisibility').onclick = () => {
    concealed = !concealed;
    displayBalance();
  };

  function updateSummary() {
    displayBalance();
    $('n7CompactDebtValue').textContent = $('total').textContent;
    day = nowInMoscow();
    // The existing marathon counts received income only, independently of shift accruals.
    const received = data.entries.reduce((sum, entry) => {
      if (entry.type !== 'income' || !(entry.date >= start && entry.date <= end && entry.date <= day)) return sum;
      return sum + Math.max(0, Number(entry.amount) || 0);
    }, 0);
    const percent = received / target * 100;
    const progress = Math.min(100, percent);
    const label = Math.round(received).toLocaleString('ru-RU') + ' ₽';
    $('n7MissionReceived').textContent = label;
    $('missionPercent').textContent = percent > 999 ? '999%+' : Math.round(percent) + '%';
    $('n7MissionBar').style.strokeDashoffset = String(100 - progress);
    $('n7MissionBar').style.visibility = progress ? 'visible' : 'hidden';
    $('marathonProgress').style.width = progress + '%';
    $('marathonValue').textContent = 'Получено ' + label + ' · ' + Math.round(percent) + '%';
    const days = Math.round((Date.parse(birthday) - Date.parse(day)) / 86400000);
    $('n7MissionDays').textContent = days > 0 ? 'До дня рождения ' + days + ' дн.' : days === 0 ? 'Сегодня день рождения!' : '';
    document.querySelector('.marathon-date').textContent = day > end ? 'Декабрь 2026' : 'До 31 декабря';
  }

  // Keep the existing page hooks (timer, diary, prayer, fridge) and provide a local back stack.
  const previousShow = window.show;
  const historyStack = [];
  const roots = new Set([...document.querySelectorAll('.bottom-tabs button')].map(button => button.dataset.page));
  function navigate(id, back = false) {
    if (!$(id)?.matches('body > section')) return;
    const from = document.body.dataset.screen;
    if (roots.has(id)) historyStack.length = 0;
    else if (!back && from && from !== id) {
      historyStack.push({ id: from, y: window.scrollY });
      if (historyStack.length > 24) historyStack.shift();
    }
    previousShow(id);
    $('n7Back').hidden = roots.has(id);
    if (id === 'home' || id === 'n7marathon' || id === 'n7capital') updateSummary();
  }
  window.show = id => navigate(id);
  $('n7Back').onclick = () => {
    const last = historyStack.pop() || { id: 'home', y: 0 };
    navigate(last.id, true);
    window.scrollTo(0, last.y);
  };

  document.addEventListener('n7-finance-saved', updateSummary);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) updateSummary(); });
  window.addEventListener('storage', e => { if (e.key === STORAGE_KEY) updateSummary(); });
  setInterval(() => {
    if (!document.hidden && day !== nowInMoscow()) {
      if (document.body.dataset.screen === 'home') navigate('home');
      else updateSummary();
    }
  }, 60000);
  document.addEventListener('click', event => {
    const b = event.target.closest('button');
    if (!b || b.disabled) return;
    try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('light'); } catch {}
  });
  const first = document.querySelector('body > section:not(.hidden)')?.id || 'home';
  navigate(first);
  if (first !== 'home') updateSummary();
})();
