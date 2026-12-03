// LINEログインとデータの読み書き。
// API_URL が空、または URL に ?demo=1 がついているときはデモデータで動く。
(function () {
  const C = window.FNV_CONFIG;
  const params = new URLSearchParams(location.search);
  const DEMO = !C.API_URL || params.get('demo') === '1';

  let idToken = null;
  let lineProfile = null;

  async function initLiff() {
    if (DEMO && !window.liff) return;
    try {
      await liff.init({ liffId: C.LIFF_ID });
    } catch (e) {
      if (DEMO) return; // デモなら LINE の外でも動かす
      throw new Error('LINEの初期化に失敗しました: ' + e.message);
    }
    if (!liff.isLoggedIn()) {
      if (DEMO && !liff.isInClient()) return;
      liff.login({ redirectUri: location.href });
      await new Promise(() => {}); // ログイン画面へ移動するまで待つ
    }
    idToken = liff.getIDToken();
    try { lineProfile = await liff.getProfile(); } catch (e) { lineProfile = null; }
  }

  async function call(action, data) {
    if (DEMO) return Demo.call(action, data || {}, lineProfile);
    const res = await fetch(C.API_URL, {
      method: 'POST',
      // text/plain にすると GAS へのリクエストで事前確認(CORS)が発生しない
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action, idToken }, data || {}))
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error);
    return json;
  }

  // ---------- デモデータ ----------
  const Demo = (function () {
    const today = new Date();
    const ymd = (d) => d.toISOString().slice(0, 10);
    const add = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
    const state = {
      me: null,
      members: [
        { id: 'm1', name: '扈山 哲平', company: 'FNV 代表', title: '代表', bio: '半径5mを幸せに。100年続く祭りを、本気の仲間と一緒につくります。', interests: '祭りづくり、採用、人材育成', sns: '', photoUrl: '', rank: 'アンバサダー', joinedAt: '2026.10', inviteCount: 5 },
        { id: 'm2', name: '中村 颯太', company: '福岡大学', title: '3年', bio: '就活の前に、大学の外で本気の大人と話してみたくて入会しました。', interests: 'イベント企画、SNS', sns: '', photoUrl: '', rank: 'キーマン', joinedAt: '2026.11', inviteCount: 2 },
        { id: 'm3', name: '田中 健太', company: '居酒屋たなか', title: '代表', bio: '天神で居酒屋を3店舗。祭りに屋台を出したいです。', interests: '飲食、屋台', sns: '', photoUrl: '', rank: 'レギュラー', joinedAt: '2026.11', inviteCount: 1 },
        { id: 'm4', name: '山本 彩', company: 'フリーランス', title: 'デザイナー', bio: '祭りのロゴやポスターを自分の手でつくってみたい。', interests: 'デザイン、ブランディング', sns: '', photoUrl: '', rank: 'レギュラー', joinedAt: '2026.12', inviteCount: 0 },
        { id: 'm5', name: '井上 蓮', company: '専門学校', title: '1年', bio: '福岡に残るか迷っていて、この街の面白い人に会いたかった。', interests: '映像', sns: '', photoUrl: '', rank: 'ルーキー', joinedAt: '2026.12', inviteCount: 0 }
      ],
      events: [
        { eventId: 'e1', date: ymd(add(19)), title: 'FNV 交流会', start: '', venue: '天神（会場は個別にご連絡します）', note: '奮ってご参加ください。知り合いを誘っての参加も大歓迎です。会員以外の方もゲストとして参加できます。', deadline: ymd(add(13)), type: '交流会', yesCount: 8 },
        { eventId: 'e2', date: ymd(add(33)), title: '定例会：各社プレゼンとフィードバック', start: '', venue: '天神', note: '', deadline: ymd(add(26)), type: '定例会', yesCount: 3 }
      ],
      answers: {}
    };
    function adminData() {
      const all = state.members.concat(state.me ? [state.me] : []);
      const fake = { e1: { yes: ['中村 颯太', '田中 健太'], maybe: ['山本 彩'], no: [] }, e2: { yes: ['扈山 哲平'], maybe: [], no: ['井上 蓮'] } };
      return {
        events: state.events.map((e) => {
          const f = fake[e.eventId] || { yes: [], maybe: [], no: [] };
          const mine = state.answers[e.eventId];
          const L = { yes: f.yes.slice(), maybe: f.maybe.slice(), no: f.no.slice() };
          if (mine && state.me) L[mine].push(state.me.name);
          const answered = [].concat(L.yes, L.maybe, L.no);
          return Object.assign({}, e, L, { published: e.published !== false, none: all.map((m) => m.name).filter((n) => answered.indexOf(n) < 0) });
        })
      };
    }
    function payload() {
      return {
        me: state.me,
        members: state.me ? state.members.concat([state.me]) : [],
        events: state.events.filter((e) => e.published !== false).map((e) => Object.assign({}, e, { myAnswer: state.answers[e.eventId] || '' })),
        admin: state.me ? adminData() : null,
        demo: true
      };
    }
    return {
      call(action, data, profile) {
        return new Promise((resolve, reject) => setTimeout(() => {
          try {
            if (action === 'bootstrap') return resolve(payload());
            if (action === 'saveProfile') {
              const p = data.profile;
              state.me = Object.assign(state.me || { id: 'me', rank: 'ルーキー', isAdmin: true, joinedAt: ymd(today).slice(0, 7).replace('-', '.'), inviteCount: 0 }, p,
                { photoUrl: data.photoData || (state.me && state.me.photoUrl) || (profile && profile.pictureUrl) || '' });
              return resolve(payload());
            }
            if (action === 'adminSaveEvent') {
              const e = data.event;
              if (!e.date || !e.title) throw new Error('開催日とタイトルを入力してください');
              const cur = state.events.find((x) => x.eventId === e.eventId);
              if (cur) Object.assign(cur, e);
              else state.events.push(Object.assign({ eventId: 'e' + Date.now(), yesCount: 0 }, e));
              state.events.sort((a, b) => a.date.localeCompare(b.date));
              return resolve(payload());
            }
            if (action === 'answer') {
              const cur = state.answers[data.eventId];
              if (cur === 'yes') throw new Error('「参加」で確定済みのため変更できません。行けなくなった場合は運営に直接ご連絡ください。');
              state.answers[data.eventId] = data.answer;
              const ev = state.events.find((e) => e.eventId === data.eventId);
              if (ev && data.answer === 'yes') ev.yesCount += 1;
              return resolve(payload());
            }
            throw new Error('unknown action');
          } catch (e) { reject(e); }
        }, 250));
      }
    };
  })();

  window.FNV_API = {
    DEMO,
    initLiff,
    call,
    lineProfile: () => lineProfile,
    isInLine: () => !!(window.liff && liff.isInClient && liff.isInClient())
  };
})();
