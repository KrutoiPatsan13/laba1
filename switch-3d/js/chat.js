/* Вопросы к Claude о выбранной детали.

   Страница живёт в двух местах, и Claude там доступен по-разному:
     на claude.ai — через возможность sample, от аккаунта посетителя;
     со своим server.py — через POST api/ask, доступ к API остаётся на сервере.
   Если нет ни того, ни другого, connect() возвращает null и страница честно
   говорит, что спросить здесь нельзя. */
(function () {
  'use strict';
  const MODEL = 'claude-haiku-5-5';
  const DATA = window.SWITCH_DATA;

  // Правила и данные, на которые опирается ответ. server.py собирает то же самое
  // из того же parts.js, поэтому менять текст нужно в обоих местах.
  const rows = (list) => list.map(([k, v]) => k + ': ' + v);
  const sheet = (p) => [
    'Деталь: ' + p.name,
    'Как определено: ' + DATA.basis[p.basis] + '. ' + p.note,
    ...(p.danger ? ['Опасно: ' + p.danger] : []),
    ...rows(p.text), ...rows(p.specs),
  ].join('\n');
  function brief(id) {
    const d = DATA.device;
    const part = DATA.parts.find((p) => p.id === id);
    const near = part ? part.links.map((l) => DATA.parts.find((p) => p.id === l)) : [];
    return [
      DATA.rules.join('\n'),
      ['Устройство: ' + d.name, ...d.about, ...rows(d.specs), d.unseen].join('\n'),
      'Все детали на модели: ' + DATA.parts.map((p) => p.name).join('; ') + '.',
      part ? 'Сейчас выбрана эта деталь.\n' + sheet(part) : 'Деталь не выбрана: вопрос об устройстве в целом.',
      ...(near.length ? ['Соседние детали.\n\n' + near.map(sheet).join('\n\n')] : []),
    ].join('\n\n');
  }

  const fail = (code, more) => Object.assign({ code }, more);

  function viaArtifact(sample) {
    return {
      kind: 'artifact', model: MODEL,
      async ask({ part, history, question, signal, onText }) {
        const r = await sample(
          [{ role: 'user', content: brief(part) + '\n\nДальше идёт разговор с посетителем.' }, ...history, { role: 'user', content: question }],
          { model: MODEL, modelTier: 'default', effort: 'medium', cache: false, signal, onText: (u) => onText(u.text) },
        );
        return { text: r.text, truncated: r.truncated, other: r.modelApplied !== MODEL };
      },
    };
  }

  function viaServer(model) {
    return {
      kind: 'server', model,
      async ask({ part, history, question, signal, onText }) {
        let text = '';
        try {
          const res = await fetch('api/ask', {
            method: 'POST', signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ part, history, question }),
          });
          if (!res.ok) throw fail(res.status === 422 ? 'invalid_request' : 'upstream_error');
          // Ответ приходит по строкам: {"text": "кусок"}, в конце {"done": true} или {"error": "код"}
          const reader = res.body.getReader(), decoder = new TextDecoder();
          let tail = '';
          for (;;) {
            const { done, value } = await reader.read();
            tail += done ? decoder.decode() : decoder.decode(value, { stream: true });
            const lines = tail.split('\n');
            tail = lines.pop();
            for (const line of lines) {
              if (!line.trim()) continue;
              const m = JSON.parse(line);
              if (m.error) throw fail(m.error);
              if (m.done) return { text, truncated: !!m.truncated };
              text += m.text;
              onText(text);
            }
            if (done) throw fail('upstream_error');
          }
        } catch (e) {
          if (e.name === 'AbortError') throw fail('cancelled', { text });
          throw fail(e.code && typeof e.code === 'string' ? e.code : 'upstream_error', e.code === 'refused' ? {} : { text });
        }
      },
    };
  }

  async function connect() {
    if (window.claude && window.claude.use) {
      const sample = await window.claude.use('sample');
      return sample ? viaArtifact(sample) : null;
    }
    if (!location.protocol.startsWith('http')) return null;
    try {
      const res = await fetch('api/status');
      const s = res.ok ? await res.json() : null;
      return s && s.service === 'switch-3d' ? Object.assign(viaServer(s.model), { ready: s.ready }) : null;
    } catch (e) {
      return null;
    }
  }

  // Что сказать посетителю, когда ответа нет
  const SAY = {
    not_granted: 'Страница не получила разрешения обращаться к Claude. Если передумаете, обновите её и разрешите.',
    sampling_disabled: 'Claude недоступен для вашего аккаунта.',
    unavailable: 'Здесь Claude недоступен.',
    no_access: 'На сервере не настроен доступ к Claude API. Как это сделать, описано в README.',
    no_model: 'Claude API не знает модель, указанную на сервере. Проверьте переменную SWITCH_CHAT_MODEL.',
    rate_limited: 'Слишком много вопросов подряд. Подождите минуту и повторите.',
    usage_limit: 'Ваш лимит Claude исчерпан. Попробуйте позже.',
    session_expired: 'Сеанс Claude истёк. Войдите заново и обновите страницу.',
    refused: 'Claude не стал отвечать на этот вопрос. Спросите иначе.',
    empty_completion: 'Claude не дал ответа. Спросите короче или конкретнее.',
    prompt_too_large: 'Разговор стал слишком длинным. Очистите его и спросите заново.',
    upstream_error: 'Связь с Claude прервалась.',
  };
  // После этих ошибок в текущем просмотре спрашивать больше бессмысленно
  const GONE = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'unavailable']);

  window.SwitchChat = {
    connect, brief, MODEL,
    explain: (e) => SAY[e.reason === 'usage_limit' ? 'usage_limit' : e.code] || (GONE.has(e.code) ? SAY.unavailable : SAY.upstream_error),
    isGone: (e) => GONE.has(e.code),
  };
})();
