/* Интерфейс: список деталей, описание, подписи на модели, управление видом,
   разговор с Claude. Данные берутся из parts.js, модель — из stage.js. */
(function () {
  'use strict';
  const DATA = window.SWITCH_DATA;
  const $ = (id) => document.getElementById(id);
  const byId = new Map(DATA.parts.map((p) => [p.id, p]));
  const order = DATA.groups.flatMap(([g]) => DATA.parts.filter((p) => p.group === g).map((p) => p.id));
  const narrow = window.matchMedia('(max-width: 1079px)');   // страница прокручивается целиком
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Весь текст попадает на страницу как текст, не как разметка
  // Число не отрываем от единицы, короткое слово от следующего
  const tight = (s) => s
    .replace(/(\d) (?=(?:[ВАм]|Вт|Гц|кГц|МГц|Ом|мм|см|КБ|МБ|кг|бит|Мбит|Гбит|битов?|°C)(?![а-яё]))/g, '$1\u00a0')
    .replace(/(^|[\s(«])([а-яё]{1,2}) /gi, '$1$2\u00a0');
  // Номера вроде 81-010-094001B03 не должны рваться на переносе
  const whole = (kid) => typeof kid !== 'string' ? kid
    : tight(kid).split(/([A-Za-z0-9.+/]+(?:-[A-Za-z0-9.+/]+)+)/).map((s, i) => {
      if (i % 2 === 0) return s;
      const n = document.createElement('span');
      n.className = 'nb';
      n.textContent = s;
      return n;
    });
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false).flatMap(whole));
    return n;
  }

  const st = { part: null, ghost: false, labels: null, cover: false, explode: 0, talks: {} };
  let stage = null;

  // ================================================================ список
  const items = new Map();
  function buildList() {
    $('groups').replaceChildren(...DATA.groups.map(([gid, title], i) => {
      const own = DATA.parts.filter((p) => p.group === gid);
      return el('details', { id: 'group-' + gid, open: i === 0 },
        el('summary', {}, el('b', {}, title), el('span', {}, String(own.length))),
        el('ul', {}, own.map((p) => {
          const b = el('button', {
            type: 'button', id: 'item-' + p.id,
            onclick: () => { select(p.id, 'list'); closeList(); },
            onpointerenter: (e) => { if (e.pointerType === 'mouse') hover(p.id); },
            onpointerleave: () => hover(null),
          }, p.name);
          items.set(p.id, b);
          return el('li', {}, b);
        })));
    }));
    opened = $('groups').firstChild;
    // Стрелки ходят по видимым строкам, как в обычном дереве
    $('groups').addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (!step) return;
      const rows = [...$('groups').querySelectorAll('summary, details[open] button')].filter((n) => n.offsetParent);
      const next = rows[rows.indexOf(document.activeElement) + step];
      if (next) { e.preventDefault(); next.focus(); }
    });
  }

  const plain = (s) => s.toLowerCase().replace(/ё/g, 'е');
  let openBefore = null;
  function search() {
    const words = plain($('find').value).split(/\s+/).filter(Boolean);
    const groups = [...$('groups').children];
    if (words.length && !openBefore) openBefore = groups.map((g) => g.open);
    let any = false;
    DATA.groups.forEach(([gid, title], i) => {
      let shown = 0;
      DATA.parts.filter((p) => p.group === gid).forEach((p) => {
        const hay = plain([p.name, p.short, title, p.note, ...p.specs.flat()].join(' '));
        const ok = words.every((w) => hay.includes(w));
        items.get(p.id).parentNode.hidden = !ok;
        if (ok) shown++;
      });
      groups[i].hidden = !shown;
      if (words.length) groups[i].open = shown > 0;
      any = any || shown > 0;
    });
    if (!words.length && openBefore) { groups.forEach((g, i) => { g.open = openBefore[i]; }); openBefore = null; reveal(); }
    $('nothing').hidden = any;
  }

  // Открыть группу выбранной детали и показать строку. Группу, открытую так в прошлый раз, закрываем
  let opened = null;
  function reveal() {
    items.forEach((b, id) => { id === st.part ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current'); });
    const b = items.get(st.part);
    if (!b) return;
    const group = b.closest('details');
    if (!group.open) {
      if (opened) opened.open = false;
      group.open = true;
      opened = group;
    }
    const box = $('groups').getBoundingClientRect(), r = b.getBoundingClientRect();
    if (r.top < box.top + 52 || r.bottom > box.bottom - 8) $('groups').scrollTop += r.top - box.top - box.height / 2;
  }

  function openList() {
    $('list').classList.add('open');
    $('scrim').hidden = false;
    $('open-list').setAttribute('aria-expanded', 'true');
    reveal();
    $('close-list').focus({ preventScroll: true });
  }
  function closeList() {
    if (!$('list').classList.contains('open')) return;
    $('list').classList.remove('open');
    $('scrim').hidden = true;
    $('open-list').setAttribute('aria-expanded', 'false');
    $('open-list').focus({ preventScroll: true });
  }

  // ========================================================= выбор детали
  function select(id, from) {
    id = byId.has(id) ? id : null;
    if (id === st.part) { if (id && from !== 'model' && stage) stage.focus(id); return; }
    st.part = id;
    if (!id) st.ghost = false;
    if (stage) {
      stage.setGhost(st.ghost);
      stage.select(id);
      if (id && from !== 'model') stage.focus(id);
      paintTags();
    }
    paintInfo();
    reveal();
    if (from !== 'hash' && location.hash.slice(1) !== (id || '')) location.hash = id || '';
    if (narrow.matches && from !== 'model' && from !== 'hash') toTop();
  }
  const near = (d) => order[(Math.max(order.indexOf(st.part), d < 0 ? 0 : -1) + d + order.length) % order.length];
  const step = (d) => select(near(d), 'step');
  const hover = (id) => { if (stage) stage.hover(id); };
  const toTop = () => window.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });

  // ============================================================= описание
  const button = (text, onclick, props) => el('button', Object.assign({ type: 'button', onclick }, props), text);
  const table = (specs) => el('table', { className: 'specs' }, el('tbody', {}, specs.map(([k, v]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, v)))));
  const pills = (ids) => el('div', { className: 'pills' }, ids.map((id) => button(byId.get(id).short, () => select(id, 'link'), {
    title: byId.get(id).name,
    onpointerenter: (e) => { if (e.pointerType === 'mouse') hover(id); },
    onpointerleave: () => hover(null),
  })));

  function warning(text) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 30 28');
    svg.setAttribute('aria-hidden', 'true');
    [['M15 1.8 28.6 26H1.4Z', 'none'], ['M16.6 8.6 11 17.4h3.6l-1.5 6.2 5.9-8.8h-3.7Z', 'currentColor']].forEach(([d, fill]) => {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d); p.setAttribute('fill', fill);
      if (fill === 'none') { p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.4'); p.setAttribute('stroke-linejoin', 'round'); }
      svg.append(p);
    });
    return el('div', { className: 'danger', role: 'note' }, svg, el('span', {}, text));
  }

  function partView(p) {
    return [
      el('h2', {}, p.name),
      el('p', { className: 'basis ' + p.basis }, el('b', {}, DATA.basis[p.basis] + '. '), p.note),
      el('div', { className: 'acts' },
        button('Приблизить', () => { if (stage) stage.focus(p.id); if (narrow.matches) toTop(); }),
        button('Приглушить остальное', (e) => {
          st.ghost = !st.ghost;
          e.currentTarget.setAttribute('aria-pressed', String(st.ghost));
          if (stage) { stage.setGhost(st.ghost); paintTags(); }
        }, { 'aria-pressed': String(st.ghost) })),
      p.danger ? warning(p.danger) : null,
      p.text.flatMap(([h, t]) => [el('h3', {}, h), el('p', {}, t)]),
      table(p.specs),
      el('h3', {}, 'Связано с'), pills(p.links),
      el('div', { className: 'turnover' },
        button('‹ ' + byId.get(near(-1)).short, () => step(-1), { title: 'Предыдущая деталь, клавиша [' }),
        button(byId.get(near(1)).short + ' ›', () => step(1), { title: 'Следующая деталь, клавиша ]' })),
    ].flat().filter(Boolean);
  }

  function deviceView() {
    const d = DATA.device;
    return [
      el('h2', {}, 'Об устройстве'),
      el('p', { className: 'tip' }, 'Коснитесь детали на модели или выберите её в списке «Детали».'),
      d.about.map((t) => el('p', {}, t)),
      table(d.specs),
      el('h3', {}, 'С чего начать'),
      pills(['cpu', 'switchchip', 'mag1', 'transformer', 'hvcap', 'spare-phy']),
      el('h3', {}, 'Чего не видно на фото'),
      el('p', {}, d.unseen),
    ].flat();
  }

  function paintInfo() {
    const p = byId.get(st.part);
    $('info').replaceChildren(...(p ? partView(p) : deviceView()), talkView());
    $('info').scrollTop = 0;
    $('ask-label').replaceChildren(...whole(p ? 'Спросить Claude о детали «' + p.short + '»' : 'Спросить Claude о коммутаторе'));
    paintSend();
  }

  // ======================================================= разговор с Claude
  const chat = window.SwitchChat.connect().catch(() => null);
  let client;                    // undefined — ещё выясняем, null — недоступен
  let asked = false;             // в этом просмотре уже спрашивали
  const running = new Map();     // деталь → AbortController
  const talkKey = () => st.part || 'device';

  chat.then((c) => {
    client = c;
    if (!c || c.ready === false) return shut(c ? 'no_access' : 'unavailable');
    const name = c.model === window.SwitchChat.MODEL ? 'Claude Haiku 5.5' : c.model;
    $('ask-note').textContent = c.kind === 'artifact'
      ? 'Отвечает ' + name + ' за счёт вашего лимита Claude. Возможны ошибки.'
      : 'Отвечает ' + name + '. Возможны ошибки.';
  });

  function shut(code) {
    client = null;
    $('ask').querySelector('.row').hidden = true;
    $('ask').classList.add('off');
    $('ask-note').textContent = window.SwitchChat.explain({ code })
      + (code === 'unavailable' && !window.claude ? ' Чат работает на странице claude.ai или через server.py, как описано в README.' : '');
    const h = document.querySelector('.hints');
    if (h) h.hidden = true;
  }

  // Ответ — обычный текст: абзацы и простые списки
  function prose(text) {
    const out = [];
    let list = null;
    for (const raw of text.split('\n')) {
      const line = raw.replace(/\*\*|`/g, '').replace(/^#+\s*/, '').trim();
      if (!line) { list = null; continue; }
      const m = line.match(/^(?:[-•*–]|(\d+)[.)])\s+(.+)/);
      if (!m) { list = null; out.push(el('p', {}, line)); continue; }
      const kind = m[1] ? 'OL' : 'UL';
      if (!list || list.tagName !== kind) { list = el(kind, m[1] ? { start: Number(m[1]) } : {}); out.push(list); }
      list.append(el('li', {}, m[2]));
    }
    return out;
  }

  function paintTurn(turn) {
    if (!turn.node) turn.node = el('div', { className: 'turn' });
    const live = turn.state === 'run';
    turn.node.replaceChildren(
      el('p', { className: 'q' }, turn.q),
      el('div', { className: 'a' },
        turn.a ? prose(turn.a) : live ? el('p', { className: 'wait' }, 'Думаю') : null),
      ...(turn.say ? [el('p', { className: 'say' }, turn.say, turn.again ? button('Повторить', () => { drop(turn); ask(turn.q); }) : null)] : []),
    );
    return turn.node;
  }
  function drop(turn) {
    const t = st.talks[talkKey()] || [];
    st.talks[talkKey()] = t.filter((x) => x !== turn);
    if (turn.node) turn.node.remove();
  }

  function talkView() {
    const p = byId.get(st.part), turns = st.talks[talkKey()] || [];
    const asks = (p ? p.ask : DATA.device.ask).filter((q) => !turns.some((t) => t.q === q));
    return el('section', { className: 'talk', 'aria-label': 'Вопросы Claude' },
      el('h2', {}, 'Спросить Claude'),
      el('div', { className: 'hints', hidden: client === null }, asks.map((q) => button(q, () => ask(q)))),
      el('div', { id: 'turns' }, turns.map(paintTurn)),
      turns.length > 1 ? button('Очистить разговор', () => { stop(); delete st.talks[talkKey()]; repaintTalk(); }, { className: 'wipe' }) : null);
  }
  function repaintTalk() {
    document.querySelector('.talk').replaceWith(talkView());
    paintSend();
  }
  function paintSend() {
    const busy = running.has(talkKey());
    $('send').textContent = busy ? 'Стоп' : 'Спросить';
    $('send').classList.toggle('stop', busy);
  }
  const stop = () => { const c = running.get(talkKey()); if (c) c.abort(); };

  async function ask(question) {
    const key = talkKey(), part = st.part;
    if (running.has(key)) return;
    const talk = st.talks[key] || (st.talks[key] = []);
    const history = talk.filter((t) => t.state === 'done').slice(-4)
      .flatMap((t) => [{ role: 'user', content: t.q }, { role: 'assistant', content: t.a }]);
    const turn = { q: question, a: '', state: 'run', say: '' };
    const ctl = new AbortController();
    talk.push(turn);
    running.set(key, ctl);
    if (client && client.kind === 'artifact' && !asked) turn.say = 'Если появится запрос, разрешите странице обратиться к Claude.';
    repaintTalk();
    turn.node.scrollIntoView({ block: 'start', behavior: calm.matches ? 'auto' : 'smooth' });
    follow = turn;
    try {
      const c = await chat;
      if (!c || client === null) throw { code: 'unavailable' };
      const r = await c.ask({ part, question, history, signal: ctl.signal, onText: (text) => { turn.a = text; turn.say = ''; paintTurn(turn); if (follow === turn) turn.node.scrollIntoView({ block: 'start' }); } });
      asked = true;
      turn.a = r.text;
      turn.state = 'done';
      turn.say = r.truncated ? 'Ответ обрезан: он вышел слишком длинным.' : r.other ? 'Haiku 5.5 сейчас недоступна, ответила другая модель Claude.' : '';
    } catch (e) {
      turn.a = e.text || '';
      turn.state = 'failed';
      turn.say = e.code === 'cancelled' ? 'Остановлено.' : window.SwitchChat.explain(e);
      if (window.SwitchChat.isGone(e)) shut(e.code); else turn.again = true;
    }
    running.delete(key);
    if (key !== talkKey()) return;
    repaintTalk();
    $('heard').textContent = [turn.a, turn.say].filter(Boolean).join(' ');   // для программ чтения с экрана: ответ целиком, а не по кускам
  }

  // Панель едет за ответом, пока вопрос не дойдёт до верха или посетитель не прокрутит сам
  let follow = null;
  ['wheel', 'touchmove', 'pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, () => { follow = null; }, { passive: true, capture: true }));

  function bindAsk() {
    const box = $('question');
    const grow = () => { box.style.height = 'auto'; box.style.height = Math.max(46, box.scrollHeight + 2) + 'px'; };
    box.addEventListener('input', grow);
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('ask').requestSubmit(); }
    });
    $('ask').addEventListener('submit', (e) => {
      e.preventDefault();
      if (running.has(talkKey())) return stop();
      const q = box.value.trim();
      if (!q) return box.focus();
      box.value = '';
      grow();
      ask(q);
    });
    return grow;
  }

  // ===================================================== подписи на модели
  // Порядок задаёт важность. Первые подписаны всегда, остальные появляются при приближении
  const LABELS = ['cpu', 'heatsink', 'transformer', 'rj45a', 'rj45b', 'db9', 'iec', 'ram1', 'spare-phy', 'mag2', 'l1',
    'hvcap', 'dcwires', 'ldo', 'l2', 'outcaps', 'mag1', 'logic', 'button', 'earth', 'spare-sfp', 'caps-18', 'caps-in', 'rs232',
    'secsink', 'xcap', 'beigebox', 'choke', 'jtag', 'y1', 'sticker', 'y2', 'conn5', 'conn2', 'jp1', 'cpufilter', 'reset', 'ram2', 'u1', 'u2', 'd1',
    'lineterm', 'spare-mag', 'disccaps', 'hvsink', 'smallcap'];
  const ALWAYS = 11, CLOSE = 330;   // сколько подписей всегда и ближе скольких мм показывать остальные
  const tags = new Map();
  let over = null, frameSize = [1, 1];

  function makeTag(id, extra) {
    const n = el('button', {
      type: 'button', tabIndex: -1, className: 'tag' + (extra || ''),
      onclick: () => select(id, 'model'),
      onpointerenter: (e) => { if (e.pointerType === 'mouse') hover(id); },
      onpointerleave: () => hover(null),
    }, byId.get(id).short);
    $('tags').append(n);
    const r = n.getBoundingClientRect();
    return { id, node: n, w: r.width, h: r.height, lift: 18, seen: true };
  }
  function paintTags() {
    $('tags').replaceChildren();
    tags.clear();
    over = null;
    if (st.part) tags.set(st.part, makeTag(st.part, ' on'));
    if (st.labels && !st.ghost) LABELS.forEach((id) => { if (!tags.has(id)) tags.set(id, makeTag(id)); });
    stage.invalidate();
  }
  function paintHover(id) {
    items.forEach((b, k) => b.classList.toggle('lit', k === id));
    if (over) { over.node.remove(); over = null; }
    if (id && id !== st.part && !(tags.has(id) && !tags.get(id).node.hidden)) over = makeTag(id, ' over');
    stage.invalidate();
  }
  function layoutTags() {
    const [W, H] = frameSize, taken = [[W - 62, H - 112, W, H]];   // угол занят кнопками масштаба
    const put = (t, pinned) => {
      const p = pinned ? stage.top(t.id) : stage.project(t.id);
      const ok = p.front && (pinned || t.seen) && p.x > -20 && p.x < W + 20 && p.y > -20 && p.y < H + 60;
      for (const lift of ok ? (pinned ? [14] : [t.lift, 18, 40]) : []) {
        const x = Math.round(Math.min(Math.max(p.x - t.w / 2, 4), W - t.w - 4));
        const y = Math.round(pinned ? Math.max(p.y - lift - t.h, 4) : p.y - lift - t.h);
        const r = [x - 7, y - 6, x + t.w + 7, y + t.h + 6];
        if (!pinned && (y < 4 || Math.abs(x - (p.x - t.w / 2)) > t.w / 3 || taken.some((q) => r[0] < q[2] && q[0] < r[2] && r[1] < q[3] && q[1] < r[3]))) continue;
        taken.push(r);
        t.lift = lift;
        t.node.hidden = false;
        t.node.style.transform = 'translate(' + x + 'px,' + y + 'px)';
        t.node.style.setProperty('--stem', Math.max(0, Math.round(p.y - y - t.h)) + 'px');
        t.node.style.setProperty('--at', Math.min(Math.max(p.x - x, 6), t.w - 6) + 'px');
        return;
      }
      t.node.hidden = true;
    };
    if (st.part && tags.has(st.part)) put(tags.get(st.part), true);
    if (over) put(over, true);
    const close = stage.distance() < CLOSE;
    let i = 0;
    tags.forEach((t, id) => { if (id === st.part) return; if (i++ < ALWAYS || close) put(t, false); else t.node.hidden = true; });
  }
  // Когда камера остановилась, убираем подписи деталей, которых не видно
  function settleTags() {
    let changed = false;
    tags.forEach((t, id) => {
      if (id === st.part) return;
      const seen = stage.visible(id);
      if (seen !== t.seen) { t.seen = seen; changed = true; }
    });
    if (changed) layoutTags();
  }

  // ==================================================================== сцена
  function isDark() {
    const t = document.documentElement.dataset.theme;
    return t ? t === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function paintTheme() {
    if (stage) stage.setTheme(isDark()
      ? { pick: '#ff9650', ghost: '#b9c6d6', ghostOpacity: 0.09, shadow: 0.42, contact: 0.7 }
      : { pick: '#ff6a13', ghost: '#5d6b7c', ghostOpacity: 0.1, shadow: 0.17, contact: 0.42 });
  }

  function buildStage(saved) {
    try {
      stage = window.SwitchStage.create($('view'), {
        label: '3D-модель вскрытого коммутатора. Стрелки поворачивают, плюс и минус меняют масштаб. Детали можно выбрать в списке.',
        wheelZoom: () => !narrow.matches,
        onPick: (id) => select(id, 'model'),
        onHover: paintHover,
        onFrame: layoutTags,
        onSettle: settleTags,
        onView: (name) => $('views').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name))),
        onResize: (w, h) => { frameSize = [w, h]; },
      });
    } catch (e) {
      console.error(e);
    }
    if (!stage) {
      $('loading').textContent = 'Браузер не смог показать 3D-модель. Описания деталей открываются из списка.';
      $('tools').hidden = true;
      document.querySelector('.zoom').hidden = true;
      return;
    }
    $('loading').remove();
    paintTheme();
    if (saved.explode) { $('explode').value = saved.explode; stage.setExplode(saved.explode / 100); }
    if (st.cover) stage.setCover(true);
    if (st.part) { stage.setGhost(st.ghost); stage.select(st.part); stage.focus(st.part); }
    paintTags();
  }

  function bindTools() {
    $('views').addEventListener('click', (e) => { const v = e.target.dataset.view; if (v && stage) stage.setView(v); });
    $('explode').addEventListener('input', (e) => { st.explode = Number(e.target.value); if (stage) stage.setExplode(st.explode / 100); });
    const toggle = (id, key, apply) => {
      const b = $(id);
      b.setAttribute('aria-pressed', String(!!st[key]));
      b.addEventListener('click', () => { st[key] = !st[key]; b.setAttribute('aria-pressed', String(st[key])); if (stage) apply(); });
    };
    toggle('toggle-labels', 'labels', paintTags);
    toggle('toggle-cover', 'cover', () => stage.setCover(st.cover));
    $('zoom-in').addEventListener('click', () => stage && stage.zoom(0.72));
    $('zoom-out').addEventListener('click', () => stage && stage.zoom(1.39));
  }

  function bindKeys() {
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range';
      if (e.key === 'Escape') {
        if ($('list').classList.contains('open')) closeList();
        else if (typing) e.target.blur();
        else select(null, 'key');
      } else if (!typing && (e.key === '[' || e.key === 'х')) step(-1);
      else if (!typing && (e.key === ']' || e.key === 'ъ')) step(1);
    });
  }

  // ==================================================================== запуск
  function start(saved) {
    saved = saved || {};
    Object.assign(st, { labels: window.innerWidth >= 700 }, saved.st || {});
    buildList();
    if (narrow.matches) $('find').placeholder = 'Найти деталь';
    $('find').addEventListener('input', search);
    $('open-list').addEventListener('click', openList);
    $('close-list').addEventListener('click', closeList);
    $('scrim').addEventListener('click', closeList);
    const grow = bindAsk();
    if (saved.draft) { $('question').value = saved.draft; grow(); }
    bindTools();
    bindKeys();

    const fromHash = location.hash.slice(1);
    if (byId.has(fromHash)) st.part = fromHash;
    paintInfo();
    reveal();
    // Своё же изменение адреса пропускаем, иначе камера поедет и после клика по модели
    window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== (st.part || '')) select(location.hash.slice(1), 'hash'); });

    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintTheme);
    new MutationObserver(paintTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // Сначала страница с текстом, потом сборка модели: она занимает долю секунды
    requestAnimationFrame(() => setTimeout(() => buildStage(st), 0));
  }

  // При обновлении версии на claude.ai страница перезагружается: сохраняем разговор и вид
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) {
    hot.snapshot(() => ({
      draft: $('question').value,
      st: Object.assign({}, st, {
        talks: Object.fromEntries(Object.entries(st.talks).map(([k, list]) => [k, list.map((t) => ({
          q: t.q, a: t.a, state: t.state === 'run' ? 'failed' : t.state, say: t.state === 'run' ? 'Прервано обновлением страницы.' : t.say, again: t.state === 'run' || t.again,
        }))])),
      }),
    }));
  }
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
})();
