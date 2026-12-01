export const icons = ['🍋','🍅','🥑','🍒','🥕','🍞','🥦','🍇','🍎','🍄','🥝','🫐'];
export const types = { regular:'상시 상품', project:'프로젝트', today:'오늘의 상품' };
export const newStore = () => ({version:1, products:[], days:{}});
export const dayKey = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul'}).format(date);
export const newDay = () => ({entries:{}, pinned:[], skipped:[], journal:'', quote:''});
export const getDay = (store, date) => store.days[date] ?? newDay();
export const entries = day => Object.values(day.entries);
export const total = rows => rows.reduce((sum, item) => sum + item.gold, 0);
export const gold = level => level === 'goal' ? 30 : 10;
export function available(product, date) {
  if (product.archived || date < product.start || (product.end && date > product.end)) return false;
  if (product.type === 'today') return date === product.start;
  return !product.weekdays.length || product.weekdays.includes(new Date(date + 'T12:00:00Z').getUTCDay());
}
export function monthly(store, month) {
  const dates = Object.keys(store.days).filter(date => date.startsWith(month + '-')).sort();
  const activity = new Map();
  for (const date of dates) {
    for (const entry of entries(store.days[date])) {
      const stats = activity.get(entry.id) ?? {name:entry.name, icon:entry.icon, count:0, minutes:0, gold:0, completed:false};
      stats.count += 1;
      stats.minutes += entry.minutes;
      stats.gold += entry.gold;
      stats.completed ||= entry.projectDone === true;
      activity.set(entry.id, stats);
    }
  }
  return {dates, activity:[...activity.values()], total:total([...activity.values()])};
}

export function saveJournal(store, date, {journal, quote, question}) {
  const day = store.days[date] ??= newDay();
  Object.assign(day, {journal, quote, question});

  const journalProduct = store.products.find(product => product.name.trim() === '하루 저널');
  const id = entries(day).find(entry => entry.source === 'journal')?.id ?? journalProduct?.id ?? 'day-mart-journal';
  const previous = day.entries[id];
  if (!journal) {
    if (previous?.source === 'journal') delete day.entries[id];
    return {added:false, removed:previous?.source === 'journal', gold:day.entries[id]?.gold ?? 0};
  }
  day.skipped = day.skipped.filter(item => item !== id);
  if (previous) return {added:false, removed:false, gold:previous.gold};
  day.entries[id] = {
    id, name:journalProduct?.name ?? '하루 저널', icon:journalProduct?.icon ?? '🍒',
    level:'small', gold:gold('small'), minutes:0, note:'', action:'저널 작성', source:'journal'
  };
  return {added:true, removed:false, gold:day.entries[id].gold};
}
