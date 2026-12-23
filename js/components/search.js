/** City search: the original mint pill, now an accessible autocomplete. */
import { searchCities } from '../api.js';
import { addRecent, clearRecents, isFavorite, placeDetail, state } from '../store.js';
import { $, debounce, html, render } from '../util.js';
import { icons } from '../icons.js';

let count = 0;

export function createSearch(root, { onSelect, onLocate }) {
  const id = `search-${count += 1}`;
  render(root, html`
    <form class="search" role="search" novalidate>
      <div class="search-field">
        <input type="text" id="${id}" role="combobox" aria-label="City name" aria-expanded="false" aria-controls="${id}-list" aria-autocomplete="list"
          placeholder="Enter city name" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search">
        <button class="search-clear" type="button" aria-label="Clear search" hidden>${icons.close}</button>
      </div>
      <button class="search-go" type="submit" aria-label="Search"><img src="Images/search.png" alt="" width="18" height="21"></button>
      <div class="search-panel" hidden>
        <p class="search-message" role="status" hidden></p>
        <div class="search-list" id="${id}-list" role="listbox" aria-label="Cities"></div>
        <button class="search-link" type="button" data-act="clear" hidden>Clear recent searches</button>
      </div>
    </form>`);

  const form = $('form', root);
  const input = $('input', root);
  const panel = $('.search-panel', root);
  const list = $('.search-list', root);
  const message = $('.search-message', root);
  const clearText = $('.search-clear', root);
  const clearRecent = $('[data-act=clear]', root);
  let options = [];
  let active = -1;
  let controller = null;

  const setOpen = (open) => {
    panel.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (!open) setActive(-1);
  };

  function setActive(index) {
    active = index;
    [...list.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === index)));
    const el = list.children[index];
    if (el) { input.setAttribute('aria-activedescendant', el.id); el.scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }

  function show(items, { text = '', busy = false, recent = false } = {}) {
    options = items;
    render(list, items.map((item, i) => html`
      <div class="search-option" role="option" id="${id}-${i}" data-i="${i}" aria-selected="false">
        ${item.locate ? icons.pin : recent ? icons.clock : isFavorite(item) ? html`<span class="is-fav">${icons.star}</span>` : icons.pin}
        <span><b>${item.name}</b><small>${item.locate ? 'Uses your device location' : placeDetail(item)}</small></span>
      </div>`));
    message.textContent = text;
    message.hidden = !text;
    message.classList.toggle('is-busy', busy);
    clearRecent.hidden = !(recent && state.recents.length);
    active = -1;
    input.removeAttribute('aria-activedescendant');
    setOpen(true);
  }

  const showStart = () => show([{ locate: true, name: 'Use my location' }, ...state.recents], { recent: true });

  async function lookUp(query) {
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    show([], { text: 'Searching', busy: true });
    try {
      const results = await searchCities(query, signal);
      if (signal.aborted) return null;
      show(results, results.length ? {} : { text: `No city called “${query}”. Check the spelling or try a larger city nearby.` });
      return results;
    } catch (error) {
      if (error.name !== 'AbortError') show([], { text: error.message });
      return null;
    }
  }
  const lookUpSoon = debounce((query) => { if (input.value.trim() === query) lookUp(query); }, 220);

  function choose(item) {
    controller?.abort();
    input.value = '';
    clearText.hidden = true;
    setOpen(false);
    input.blur();
    if (item.locate) { onLocate(); return; }
    addRecent(item);
    onSelect(item);
  }

  input.addEventListener('focus', () => { if (!input.value.trim()) showStart(); else if (options.length) setOpen(true); });
  input.addEventListener('input', () => {
    const query = input.value.trim();
    clearText.hidden = !input.value;
    controller?.abort();
    if (!query) showStart();
    else if (query.length < 2) show([], { text: 'Keep typing to see matching cities.' });
    else lookUpSoon(query);
  });
  input.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
      e.preventDefault();
      if (panel.hidden) setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + options.length) % options.length);
    } else if (e.key === 'Escape') { setOpen(false); }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = input.value.trim();
    if (active >= 0) { choose(options[active]); return; }
    if (!query) { input.focus(); showStart(); message.textContent = 'Type a city name to search.'; message.hidden = false; return; }
    if (query.length < 2) return;
    const results = await lookUp(query);
    if (results?.length && input.value.trim() === query) choose(results[0]);
  });
  panel.addEventListener('mousedown', (e) => e.preventDefault()); // keep focus in the input
  list.addEventListener('click', (e) => {
    const option = e.target.closest('.search-option');
    if (option) choose(options[Number(option.dataset.i)]);
  });
  clearText.addEventListener('click', () => { input.value = ''; clearText.hidden = true; controller?.abort(); input.focus(); showStart(); });
  clearRecent.addEventListener('click', () => { clearRecents(); showStart(); });
  form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) setOpen(false); });
}
