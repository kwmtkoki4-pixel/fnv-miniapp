// FNV メンバー 画面
(function () {
  const C = window.FNV_CONFIG;
  const API = window.FNV_API;
  const $app = document.getElementById('app');
  const $sheet = document.getElementById('sheet');
  const $toast = document.getElementById('toast');

  const RANKS = [
    { lv: 1, name: 'ルーキー', perk: '交流会・定例会に参加できる' },
    { lv: 2, name: 'レギュラー', perk: '定例会でのプレゼン枠' },
    { lv: 3, name: 'キーマン', perk: '祭りの担当リーダーに立候補できる' },
    { lv: 4, name: 'アンバサダー', perk: '協賛席への招待・登壇機会' }
  ];
  const rankLv = (name) => (RANKS.find((r) => r.name === name) || RANKS[0]).lv;
  const WD = ['日', '月', '火', '水', '木', '金', '土'];

  let S = { me: null, members: [], events: [], archive: [], news: [], demo: false };
  let ui = { confirming: null, busy: false, preview: null, query: '', guest: null };
  // GASの版。古い版のときは、保存できない項目を画面に出さない
  const verNo = () => Number(String(S.ver || '').replace(/^v/, '')) || 0;
  const hasGuests = () => verNo() >= 8;

  // ---------- 小物 ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function parseDate(s) { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); }
  function todayStart() { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function md(s) { if (!s) return '未定'; const d = parseDate(s); return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')}`; }
  function mdw(s) { if (!s) return '未定'; const d = parseDate(s); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; }
  function wday(s) { if (!s) return ''; return WD[parseDate(s).getDay()] + '曜日'; }
  function daysLeft(s) { return Math.round((parseDate(s) - todayStart()) / 86400000); }
  function closed(ev) { return ev.deadline && daysLeft(ev.deadline) < 0; }
  function toast(msg) {
    $toast.textContent = msg; $toast.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { $toast.hidden = true; }, 3200);
  }
  function para(t) { return esc(t).replace(/\n/g, '<br>'); }
  function ymdOf(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function avatar(m, cls) {
    return m.photoUrl
      ? `<img class="${cls}" src="${esc(thumb(m.photoUrl))}" alt="">`
      : `<span class="${cls} ph-empty" aria-hidden="true">${esc((m.name || '?').slice(0, 1))}</span>`;
  }

  // ---------- 会員証 ----------
  // 保存は大きく、一覧の表示は軽く（ドライブの写真だけ小さい版を読む）
  function thumb(u) { return /^https:\/\/lh3\.googleusercontent\.com\/d\/[^=]+$/.test(u || '') ? u + '=w480' : u; }

  function memberCard(m, lvOverride) {
    const lv = lvOverride || rankLv(m.rank);
    const r = RANKS[lv - 1];
    return `
    <div class="mcard r${lv}" role="img" aria-label="${esc(m.name)}さんの会員証（${r.name}）">
      <div class="mc-pat"></div><div class="mc-dots"></div><div class="mc-stripe"></div><div class="mc-shine"></div>
      <div class="mc-body">
        <div class="mc-top">
          <div><div class="mc-logo">FNV</div><div class="mc-sub">FUKUOKA NEW VINTAGE</div></div>
          <div class="mc-rank"><div class="mc-sub">MEMBER · RANK ${lv}</div><div class="mc-rname">${r.name}</div></div>
        </div>
        <div class="mc-bottom">
          ${avatar(m, 'mc-ph')}
          <div class="mc-who"><div class="mc-name">${esc(m.name)}</div><div class="mc-org">${esc([m.company, m.title].filter(Boolean).join('・'))}</div></div>
          <div class="mc-since"><div class="mc-sub">入会</div><div class="mc-ym">${esc(m.joinedAt || '')}</div></div>
        </div>
      </div>
    </div>`;
  }

  // ---------- 出欠 ----------
  const ANS = { yes: '参加', maybe: '未定', no: '不参加' };
  function rsvp(ev, dark) {
    if (!ev.date) return '<p class="rs-msg">日程が決まりしだい、ここから出欠を回答できるようになります。</p>';
    const a = ev.myAnswer || '';
    const locked = a === 'yes';
    const isClosed = closed(ev);
    const confirming = ui.confirming === ev.eventId;
    const editing = !confirming && ui.guest && ui.guest.ev === ev.eventId;
    const btn = (key) => {
      const on = a === key;
      const dis = ui.busy || isClosed || (locked && key !== 'yes');
      return `<button class="rs-btn${on ? ' on' : ''}" data-act="answer" data-ev="${esc(ev.eventId)}" data-ans="${key}" ${dis ? 'disabled' : ''} aria-pressed="${on}">${ANS[key]}</button>`;
    };
    let msg = '';
    if (locked) msg = `「参加」で確定しています。当日お会いできるのを楽しみにしています。<br><a href="${esc(C.CONTACT_URL)}" class="link">行けなくなったら運営に連絡する</a>`;
    else if (a === 'maybe') msg = `「未定」で受け付けました。締切${ev.deadline ? `（${mdw(ev.deadline)}）` : ''}までは「参加」「不参加」に変えられます。未定のまま締切を過ぎると不参加の扱いです。`;
    else if (a === 'no') msg = '「不参加」で受け付けました。締切までは変更できます。';
    else if (isClosed) msg = '回答の締切を過ぎました。参加したい場合は運営にご連絡ください。';
    return `
    <div class="rsvp${dark ? ' dark' : ''}">
      ${confirming ? `
        <div class="confirm">
          <p><b>「参加」で確定しますか？</b><br>${hasGuests() ? '参加の回答は、あとから変えられません。一緒に来る人は、締切まで変えられます。' : '確定すると、あとから変更できません。'}</p>
          ${hasGuests() ? guestPicker('一緒に来る人は？') : ''}
          <div class="confirm-btns">
            <button class="btn primary" data-act="confirmYes" data-ev="${esc(ev.eventId)}" ${ui.busy ? 'disabled' : ''}>参加で確定</button>
            <button class="btn ghost" data-act="cancelYes">戻る</button>
          </div>
        </div>` : `<div class="rs-row">${btn('yes')}${btn('maybe')}${btn('no')}</div>`}
      ${locked && hasGuests() ? (editing ? `
        <div class="confirm">
          ${guestPicker('一緒に来る人')}
          <div class="confirm-btns">
            <button class="btn primary" data-act="saveGuests" data-ev="${esc(ev.eventId)}" ${ui.busy ? 'disabled' : ''}>保存する</button>
            <button class="btn ghost" data-act="cancelGuests">戻る</button>
          </div>
        </div>` : guestLine(ev, isClosed)) : ''}
      ${msg && !confirming ? `<p class="rs-msg">${msg}</p>` : ''}
    </div>`;
  }

  // 連れてくる人（ゲスト）の人数と名前
  // 1人に1枠。枠の数がそのまま人数になる（名前は空欄でもよい）
  const GUEST_MAX = 9;
  const guestNames = (g) => String((g && g.names) || '').split('\n').map((x) => x.trim()).filter(Boolean);
  function guestSlots(g) {
    const list = guestNames(g).slice(0, GUEST_MAX);
    while (list.length < Math.min(Number((g && g.count) || 0), GUEST_MAX)) list.push('');
    return list;
  }
  const guestData = () => ({ count: ui.guest.list.length, names: ui.guest.list.map((x) => x.trim()).filter(Boolean).join('\n') });
  function guestPicker(label) {
    const list = (ui.guest && ui.guest.list) || [];
    return `
    <div class="guest">
      <div class="guest-row"><span>${label}</span><span><b class="num" aria-live="polite">${list.length}</b> 名</span></div>
      ${list.map((n, i) => `<div class="slot"><input id="g_name_${i}" data-guest="${i}" value="${esc(n)}" placeholder="${i === 0 ? '例：田中さん（飲食店経営）' : 'お名前'}" aria-label="${i + 1}人目のお名前" maxlength="40"><button type="button" data-act="guestDel" data-i="${i}" aria-label="${i + 1}人目の枠を消す">×</button></div>`).join('')}
      ${list.length < GUEST_MAX ? `<button type="button" class="btn outline add" data-act="guestAdd">＋ 1人追加</button>` : ''}
      <p class="rs-msg">${list.length ? 'お名前がまだわからない人は、空欄のままで大丈夫です。お名前は運営だけに見えます。' : '会員でない方も一緒に来られます。'}</p>
    </div>`;
  }
  function guestLine(ev, isClosed) {
    const g = ev.myGuests || { count: 0, names: '' };
    const text = g.count ? `一緒に来る人 <b>${g.count}名</b>${g.names ? `<br><small>${guestNames(g).map(esc).join('、')}</small>` : ''}` : '一緒に来る人はまだいません';
    return `<div class="guest-line"><span>${text}</span>${isClosed ? '' : `<button class="btn ghost sm" data-act="editGuests" data-ev="${esc(ev.eventId)}">${g.count ? '変更' : '＋ 追加'}</button>`}</div>`;
  }
  const headcount = (ev) => `${Number(ev.yesCount || 0)}名${ev.guestCount ? `＋ゲスト${ev.guestCount}名` : ''}`;

  // 人数の目標と、自分が誘った人数
  const goalOf = () => (S.goal === undefined ? C.GOAL : S.goal);
  function myInvites() {
    const g = goalOf();
    const joined = Number(S.me.inviteCount || 0);
    const guests = S.me.guestCount;
    return `
      <div class="mine">
        ${guests === undefined ? '' : `<div><small>交流会に誘った人</small><b class="num">${Number(guests)}</b><span>名</span></div>`}
        <div><small>紹介で入会した人</small><b class="num">${joined}</b><span>名</span></div>
      </div>
      ${guests !== undefined && g && g.perMember ? `<p class="sub">目安は、${g.date ? `${parseDate(g.date).getMonth() + 1}月までに` : ''}交流会へ<b>${g.perMember}名</b>です。</p>` : ''}`;
  }
  function goalBlock() {
    const g = goalOf();
    if (!g || !g.count) return '';
    const n = S.members.length, left = Math.max(g.count - n, 0);
    return `
      <section class="block goal">
        <div class="eyebrow">GOAL</div>
        <h2>${left ? `${g.count}名まで、あと<span class="num">${left}</span>名` : `${g.count}名に届きました！`}</h2>
        <div class="bar" role="img" aria-label="${g.count}名のうち${n}名"><span style="width:${Math.min(100, Math.round(n / g.count * 100))}%"></span></div>
        <p class="sub">いま${n}名${g.date ? `。${mdw(g.date)}の交流会までの目標です` : ''}</p>
        ${myInvites()}
      </section>`;
  }

  // ---------- 画面 ----------
  function nav(active) {
    const item = (id, label, path) => `<a href="#${id}" class="${active === id ? 'on' : ''}" ${active === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>${label}</a>`;
    return `<nav class="nav" style="grid-template-columns:repeat(${S.me && S.me.isAdmin ? 5 : 4},1fr)">
      ${item('home', 'ホーム', '<path d="M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z"/>')}
      ${item('events', '出欠', '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>')}
      ${item('members', 'メンバー', '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.2.6 3.5 2.8 3.5 6"/>')}
      ${item('me', 'マイページ', '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="12" r="2.2"/><path d="M13 10.5h5M13 13.5h3.5"/>')}
      ${S.me && S.me.isAdmin ? item('admin', '運営', '<path d="M12 3l7 3v5c0 4.4-3 8.2-7 10-4-1.8-7-5.6-7-10V6z"/><path d="M9 12l2 2 4-4"/>') : ''}
    </nav>`;
  }
  function demoBar() {
    return S.demo ? '<div class="demo">デモ表示中（スプレッドシート未接続）</div>' : '';
  }

  function viewHome() {
    const me = S.me;
    // 次回 = 回答を受け付けているいちばん近いイベント（なければ日程が決まっている直近のもの）
    const dated = S.events.filter((e) => e.date);
    const next = dated.find((e) => !closed(e)) || dated[0];
    const after = next ? dated.filter((e) => e.date > next.date) : [];
    const fest = daysLeft(C.FESTIVAL_DATE);
    return `${demoBar()}
    <header class="hero">
      <img src="assets/hero.jpg" alt="" class="hero-bg">
      <div class="hero-in">
        <div class="brand"><img src="assets/icon.png" alt="" width="36" height="36"><span>FUKUOKA NEW VINTAGE</span></div>
        <h1>おかえりなさい、<br>${esc(me.name)}さん</h1>
      </div>
    </header>
    <main class="main">
      ${next ? `
      <section class="next">
        <div class="next-head"><span class="eyebrow">NEXT EVENT</span>${next.myAnswer ? `<span class="pill a-${next.myAnswer}">${ANS[next.myAnswer]}</span>` : '<span class="pill warn">未回答</span>'}</div>
        <a href="#events" class="next-main">
          <span class="num big">${md(next.date)}</span>
          <span><b>${esc(next.title)}</b><small>${wday(next.date)}${next.start ? ' ／ ' + esc(next.start) : ''}${next.venue ? ' ／ ' + esc(next.venue) : ''}</small></span>
        </a>
        <div class="next-foot"><span>締切 <b>${next.deadline ? mdw(next.deadline) : '—'}</b></span><span>知人を誘っての参加も大歓迎</span></div>
        ${rsvp(next, true)}
        ${after.length ? `<a href="#events" class="next-more"><span>その先の日程 <b>${after.slice(0, 3).map((e) => mdw(e.date)).join('、')}</b></span><span aria-hidden="true">→</span></a>` : ''}
      </section>` : '<section class="empty">次の予定は準備中です。決まりしだいお知らせします。</section>'}

      <div class="tiles">
        <a class="tile" href="#news"><span class="eyebrow">MATSURI</span><span><span class="num">${fest > 0 ? fest : 0}</span> 日</span><small>祭りの開催まで</small></a>
        <a class="tile" href="#members"><span class="eyebrow">MEMBERS</span><span><span class="num">${S.members.length}</span> 名</span><small>メンバーを見る</small></a>
        <a class="tile rank-tile r${rankLv(me.rank)}" href="#me"><span class="eyebrow">MY CARD</span><b>${esc(me.rank || 'ルーキー')}</b><small>会員証を見る</small></a>
        <button class="tile accent" data-act="invite"><span class="eyebrow">INVITE</span><b>仲間を誘う</b><small>招待リンクを送る</small></button>
      </div>

      ${goalBlock()}

      <section class="progress">
        <div class="sec-head"><div><span class="eyebrow">PROGRESS</span><h2>祭りの進捗</h2></div>${S.news.length ? '<a href="#news" class="link">すべて見る</a>' : ''}</div>
        ${S.news.length ? S.news.slice(0, 2).map(newsCard).join('') : '<p class="sub">進捗はここでお知らせします。</p>'}
      </section>

      ${S.archive.length ? `<a href="#archive" class="arch-link"><span><span class="eyebrow">ARCHIVE</span><b>過去のイベント</b><small>${esc(S.archive[0].title)}${S.archive.length > 1 ? ` ほか${S.archive.length - 1}件` : ''}</small></span><span aria-hidden="true">→</span></a>` : ''}
    </main>`;
  }

  // ---------- 祭りの進捗 ----------
  function newsCard(n) {
    return `
    <button class="news" data-act="openNews" data-id="${esc(n.id)}">
      ${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy">` : ''}
      <span class="news-t"><small>${esc(n.date.replace(/-/g, '.'))}・${esc(n.type)}</small><b>${esc(n.title)}</b><span class="news-b">${esc(n.body.slice(0, 60))}${n.body.length > 60 ? '…' : ''}</span></span>
    </button>`;
  }
  function viewNews() {
    return `${demoBar()}
    <header class="pagehead"><a href="#home" class="back">← ホームへ戻る</a><span class="eyebrow">PROGRESS</span><h1>祭りの進捗</h1><p>第1弾「${esc(C.FESTIVAL_NAME)}」まで、あと<span class="num"> ${Math.max(daysLeft(C.FESTIVAL_DATE), 0)} </span>日。決まったことをここでお知らせします。</p></header>
    <main class="main">
      ${S.news.length ? S.news.map(newsCard).join('') : '<section class="empty">まだ投稿はありません。</section>'}
    </main>`;
  }
  function openNews(id) {
    const n = S.news.find((x) => x.id === id);
    if (!n) return;
    openSheet(`${esc(n.title)}`, `
      ${n.image ? `<img class="sheet-img" src="${esc(n.image)}" alt="">` : ''}
      <section><div class="eyebrow dk">${esc(n.date.replace(/-/g, '.'))}・${esc(n.type)}</div><h2 class="sheet-h">${esc(n.title)}</h2><p>${para(n.body)}</p></section>`);
  }

  // ---------- 過去のイベント ----------
  function viewArchive() {
    return `${demoBar()}
    <header class="pagehead"><a href="#events" class="back">← 出欠へ戻る</a><span class="eyebrow">ARCHIVE</span><h1>過去のイベント</h1><p>これまでの交流会・定例会の様子です。</p></header>
    <main class="main">
      ${S.archive.length ? S.archive.map((ev) => `
      <article class="event arch">
        <div class="ev-head"><span class="eyebrow">${esc(ev.type || 'イベント')}</span></div>
        <div class="ev-date"><span class="num big">${md(ev.date)}</span><span>${ev.date.slice(0, 4)}年・${wday(ev.date)}</span></div>
        <h2>${esc(ev.title)}</h2>
        ${ev.photos && ev.photos.length ? `<div class="photos">${ev.photos.map((u) => `<button data-act="zoom" data-src="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
        ${ev.report ? `<p class="note">${para(ev.report)}</p>` : '<p class="sub">レポートは準備中です。</p>'}
        ${S.me.isAdmin ? `<a href="#admin/${encodeURIComponent(ev.eventId)}" class="btn outline">写真・レポートを編集</a>` : ''}
      </article>`).join('') : '<section class="empty">まだ過去のイベントはありません。</section>'}
    </main>`;
  }

  // ---------- 仲間を誘う ----------
  function inviteUrl() { return `https://miniapp.line.me/${C.LIFF_ID}?ref=${encodeURIComponent(S.me.inviteCode || '')}`; }
  function inviteText() {
    return `【コミュニティ参加の招待】\n福岡に「100年続く文化」をつくるコミュニティ、Fukuoka New Vintage（FNV）に入っています。\nその第1弾として、2027年の祭りに向けて動いています。\n毎月の交流会は、会員でなくても1人でも気軽に来られます。\nよかったら一度のぞきに来ませんか？\n\n▼公式LINE（ここから交流会に申し込めます）\n${C.FRIEND_URL || C.CONTACT_URL}`;
  }
  function openInvite() {
    openSheet('仲間を誘う', `
      <section><div class="eyebrow dk">INVITE</div><h2 class="sheet-h">仲間を誘う</h2>
        <p>FNVの公式LINEの友だち追加リンクを、LINEで友だちに送れます。登録するときに紹介者の欄に「${esc(S.me.name)}」と入れてもらうと、紹介した人として数えられます。</p></section>
      ${inviteDates()}
      <section><div class="eyebrow dk">送るメッセージ</div><p class="preview">${para(inviteText())}</p></section>
      <button class="btn primary wide" data-act="shareInvite">LINEで友だちに送る</button>
      <button class="btn outline" data-act="copyInvite">リンクだけコピー</button>
      <p class="sub center">紹介で入会した人 <b class="num">${Number(S.me.inviteCount || 0)}</b> 名</p>`);
  }
  // 声をかけるときに伝える日程（送る文そのものは変えない）
  function inviteDates() {
    const d = S.events.filter((e) => e.date).slice(0, 3);
    if (!d.length) return '';
    return `<section><div class="eyebrow dk">これからの交流会</div><p><b>${d.map((e) => mdw(e.date)).join('、')}</b>${d.length > 1 ? '<br>直近の日が難しい人には、その次の日を伝えてください。' : ''}</p></section>`;
  }
  async function shareInvite() {
    const text = inviteText();
    try {
      if (window.liff && liff.isApiAvailable && liff.isApiAvailable('shareTargetPicker')) {
        const r = await liff.shareTargetPicker([{ type: 'text', text }]);
        if (r) { toast('送りました。ありがとうございます！'); closeSheet(); }
        return;
      }
    } catch (e) { /* 使えないときは下の方法で送る */ }
    location.href = 'https://line.me/R/share?text=' + encodeURIComponent(text);
  }
  async function copyInvite() {
    const url = C.FRIEND_URL || C.CONTACT_URL;
    try { await navigator.clipboard.writeText(url); toast('リンクをコピーしました'); }
    catch (e) { window.prompt('このリンクをコピーしてください', url); }
  }

  function viewEvents() {
    // 出欠を取るのは直近の2回まで（＋日程未定のもの）。その先は日程だけ並べる
    const dated = S.events.filter((e) => e.date);
    const cards = dated.slice(0, 2).concat(S.events.filter((e) => !e.date));
    const later = dated.slice(2);
    return `${demoBar()}
    <header class="pagehead"><span class="eyebrow">EVENTS</span><h1>告知と出欠</h1></header>
    <main class="main">
      <section class="howto">
        <div class="eyebrow">HOW IT WORKS</div>
        <ol>
          <li>締切は開催日の<b>約1週間前</b>です</li>
          <li>早めの回答が、運営の準備の助けになります</li>
          <li>「未定」「不参加」は締切まで変更できます。<b>「参加」は確定すると変更できません</b></li>
          <li>参加にした後に行けなくなったら、<b>運営に直接ご連絡</b>ください</li>
        </ol>
      </section>
      ${cards.length ? cards.map((ev, i) => `
      <article class="event">
        <div class="ev-head"><span class="eyebrow">${i === 0 ? '<span class="new">NEW</span>' : ''}${esc(ev.type || 'イベント')}</span>${!ev.date ? '<span class="pill">日程調整中</span>' : ev.myAnswer ? `<span class="pill a-${ev.myAnswer}">${ANS[ev.myAnswer]}</span>` : '<span class="pill warn">未回答</span>'}</div>
        <div class="ev-date"><span class="num big">${md(ev.date)}</span><span>${wday(ev.date)}</span></div>
        <h2>${esc(ev.title)}</h2>
        <p class="sub">${[ev.start, ev.venue].filter(Boolean).map(esc).join(' ／ ')}</p>
        ${ev.note ? `<p class="note">${esc(ev.note).replace(/\n/g, '<br>')}</p>` : ''}
        ${ev.date ? `<div class="ev-meta">
          <div><small>回答締切</small><b>${ev.deadline ? mdw(ev.deadline) + ' 23:59' : '—'}</b></div>
          <div class="right">${ev.deadline && !closed(ev) ? `<span class="warn-t">あと ${daysLeft(ev.deadline)}日</span>` : ''}<small>参加予定 ${headcount(ev)}</small></div>
        </div>` : ''}
        ${rsvp(ev, false)}
      </article>`).join('') : '<section class="empty">次の予定は準備中です。</section>'}
      ${later.length ? `
      <section class="block later">
        <div class="eyebrow">SCHEDULE</div>
        <h2>その先の日程</h2>
        <ul>${later.map((ev) => `<li><b class="num">${md(ev.date)}</b><span>${wday(ev.date)}</span><span>${esc(ev.title)}</span></li>`).join('')}</ul>
        <p class="sub">出欠は、開催が近づくとここで回答できます。日程は変わることがあります。</p>
      </section>` : ''}
      ${S.archive.length ? `<a href="#archive" class="arch-link"><span><span class="eyebrow">ARCHIVE</span><b>過去のイベント</b><small>写真とレポート ${S.archive.length}件</small></span><span aria-hidden="true">→</span></a>` : ''}
    </main>`;
  }

  function viewMembers() {
    const q = ui.query.trim().toLowerCase();
    const list = S.members
      .slice()
      .sort((a, b) => rankLv(b.rank) - rankLv(a.rank) || String(a.joinedAt).localeCompare(String(b.joinedAt)))
      .filter((m) => !q || [m.name, m.company, m.title, m.interests, m.bio].join(' ').toLowerCase().includes(q));
    return `${demoBar()}
    <header class="pagehead"><span class="eyebrow">MEMBERS</span><h1>メンバー</h1><p>${S.members.length}名の仲間がいます。タップすると会員証とプロフィールが見られます。</p></header>
    <main class="main">
      <label class="search"><span class="sr">メンバーを検索</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
        <input type="search" id="q" placeholder="名前・会社・得意分野で探す" value="${esc(ui.query)}">
      </label>
      <div class="grid" id="mgrid">
        ${list.map((m) => `
        <button class="mtile" data-act="openMember" data-id="${esc(m.id)}">
          <span class="frame r${rankLv(m.rank)}">${avatar(m, 'mt-ph')}<span class="mt-rank">${esc(m.rank || 'ルーキー')}</span></span>
          <span class="mt-name">${esc(m.name)}</span>
          <span class="mt-org">${esc(m.company)}</span>
        </button>`).join('') || '<p class="empty">見つかりませんでした</p>'}
      </div>
    </main>`;
  }

  function viewMe() {
    const me = S.me;
    const mine = rankLv(me.rank);
    return `${demoBar()}
    <header class="mehead">
      <div class="row"><span class="eyebrow">MEMBER CARD</span></div>
      <div class="cardwrap">${memberCard(me)}</div>
      <p class="hint">ランクが上がると、会員証もアップグレードします</p>
      <a href="#profile" class="btn outline light">プロフィールを編集</a>
    </header>
    <main class="main">
      <section class="block">
        <div class="eyebrow">STEPS</div>
        <h2>ランクと特典 <span class="tag">仮案</span></h2>
        <ol class="steps">${RANKS.map((r) => `<li class="${r.lv === mine ? 'cur' : ''}"><span class="num">${r.lv}</span><span><b>${r.name}</b><small>${r.perk}</small></span></li>`).join('')}</ol>
        <p class="sub">ランクは運営が定期的に見直します。</p>
      </section>
      <section class="block">
        <div class="eyebrow">INVITE</div>
        <h2>仲間を誘う</h2>
        ${myInvites()}
        <button class="btn primary" data-act="invite">招待リンクを送る</button>
      </section>
      <section class="block soft">
        <div class="eyebrow">HOW TO RANK UP</div>
        <h2>ランクが上がる関わり方</h2>
        <ul class="ways">
          <li>出欠を早めに回答する（締切は開催の約1週間前）</li>
          <li>交流会・定例会に参加する</li>
          <li>誘った人が交流会に来てくれる</li>
          <li>アンケートに答える</li>
          <li>祭りの担当チームで動く</li>
        </ul>
      </section>
    </main>`;
  }

  // プロフィール編集の紹介者: メンバーの氏名から選ぶ（名前の書き方の違いで数え漏れないように）
  function refPicker(m) {
    const cur = String(m.referrer || '');
    const names = S.members.filter((x) => x.id !== 'me').map((x) => x.name).filter(Boolean);
    const sq = (v) => String(v).replace(/[\s\u3000]/g, '');
    const inList = names.some((n) => sq(n) === sq(cur));
    const opts = ['<option value="">なし</option>']
      .concat(cur && !inList ? [`<option value="${esc(cur)}" selected>${esc(cur)}</option>`] : [])
      .concat(names.map((n) => `<option value="${esc(n)}" ${inList && sq(n) === sq(cur) ? 'selected' : ''}>${esc(n)}</option>`));
    return `<label class="field"><span>紹介者 <i>任意</i></span><select id="f_ref">${opts.join('')}</select></label>`;
  }

  function viewProfile(first) {
    const m = S.me || {};
    const lp = API.lineProfile();
    const photo = m.photoUrl || (lp && lp.pictureUrl) || '';
    const name = m.name || (lp && lp.displayName) || '';
    const field = (id, label, req, val, ph, multi) => `
      <label class="field"><span>${label} ${req ? '<em>必須</em>' : '<i>任意</i>'}</span>
        ${multi ? `<textarea id="${id}" rows="${multi === true ? 4 : multi}" placeholder="${ph}" ${req ? 'required' : ''}>${esc(val)}</textarea>`
                : `<input id="${id}" value="${esc(val)}" placeholder="${ph}" ${req ? 'required' : ''}>`}
      </label>`;
    return `${demoBar()}
    <header class="pagehead">
      ${first ? '' : '<a href="#me" class="back">← マイページへ戻る</a>'}
      <span class="eyebrow">${first ? 'WELCOME' : 'PROFILE'}</span>
      <h1>${first ? 'プロフィール登録' : 'プロフィール編集'}</h1>
      ${first ? '<p>FNVへようこそ。メンバー同士が知り合えるよう、はじめにプロフィールを登録してください。メンバー一覧に表示されます。</p>' : ''}
    </header>
    <main class="main">
      <form id="pform" class="form" novalidate>
        <div class="photo">
          ${photo ? `<img id="ph_img" src="${esc(photo)}" alt="">` : '<span class="ph-empty" id="ph_img"></span>'}
          <div>
            <label class="btn outline sm">写真を変更<input type="file" id="f_photo" accept="image/*" hidden></label>
            <p>未設定のときはLINEのアイコンを使います。<br>顔がわかる写真がおすすめです。</p>
          </div>
        </div>
        ${field('f_name', '氏名', true, name, '例：福岡 太郎')}
        ${field('f_company', '会社名・学校名', true, m.company, '例：株式会社〇〇／〇〇大学')}
        ${field('f_title', '役職・学年', true, m.title, '例：代表取締役／3年')}
        ${field('f_bio', '事業内容・自己紹介', true, m.bio, 'どんなことをしているか、FNVでやってみたいこと', true)}
        ${field('f_interests', 'つながりたい分野', false, m.interests, '例：飲食、デザイン、採用')}
        ${field('f_sns', 'HP・SNS', false, m.sns, 'https://')}
        ${first ? `${field('f_ref', '紹介者', false, S.inviter || '', 'FNVを紹介してくれた人の名前（いれば）')}
          ${S.inviter ? `<p class="sub">${esc(S.inviter)}さんからの招待リンクで開いたので、名前を入れてあります。違うときは直してください。</p>` : ''}` : (S.ver ? refPicker(m) : '')}
        ${field('f_turn', '仕事や人生の転機', false, m.turningPoint, 'いつ、何があって、どう変わったかを具体的に書いてください。そのとき考えていたことや、今振り返って思うことも教えてください（話せる範囲で大丈夫です）。例：28歳で会社を辞めて独立。きっかけは〇〇で、最初の1年は〇〇に苦労した', 7)}
        ${field('f_passion', '今いちばん熱中していること', false, m.passion, '仕事でも趣味でも大丈夫です。何に、どのくらい、なぜハマっているのかを具体的に書いてください。例：週3でキャンプ。始めたきっかけは子どもで、今は道具を自作している', 7)}
        ${S.ver ? field('f_fest', '祭りや福岡の思い出', false, m.festival, '祭りの思い出や「祭りでこんなことをやってみたい」こと、福岡とのつながりなど、話せる範囲で書いてください。例：子どもの頃の山笠、今年の祭りで裏方をやってみたい', 7) : ''}
        <p class="err" id="ferr" hidden></p>
        <button class="btn primary wide" type="submit" ${ui.busy ? 'disabled' : ''}>${first ? '登録してはじめる' : '保存する'}</button>
        ${first ? '<p class="sub center">プロフィールは、あとからマイページで変更できます</p>' : ''}
      </form>
    </main>`;
  }

  // ---------- 運営 ----------
  function viewAdmin() {
    const A = (S.admin && S.admin.events) || [];
    const t = ymdOf(new Date());
    const from = ymdOf(new Date(Date.now() - 30 * 86400000));
    const coming = A.filter((ev) => ev.date >= t);
    const recent = A.filter((ev) => ev.date >= from && ev.date < t).concat(coming.slice(0, 2), A.filter((ev) => !ev.date));
    const later = coming.slice(2);
    const older = A.filter((ev) => ev.date && ev.date < from).reverse();
    const N = (S.admin && S.admin.news) || [];
    const list = (label, cls, names) => `
      <details class="who ${cls}"${cls === 'none' && names.length ? ' open' : ''}>
        <summary><span>${label}</span><b>${names.length}</b></summary>
        <p>${names.length ? names.map(esc).join('、') : 'なし'}</p>
      </details>`;
    const guestList = (ev) => `
      <details class="who guest"${ev.guests.length ? ' open' : ''}>
        <summary><span>ゲスト（連れてくる人）</span><b>${ev.guestCount}</b></summary>
        <p>${ev.guests.length ? ev.guests.map((g) => `${esc(g.by)}さんが${g.count}名${g.names ? `：${guestNames(g).map(esc).join('、')}` : ''}`).join('<br>') : 'なし'}</p>
      </details>`;
    return `${demoBar()}
    <header class="pagehead"><span class="eyebrow">ADMIN</span><h1>運営</h1><p>運営メンバーだけに表示されています。出欠の確認とイベントの追加ができます。</p></header>
    <main class="main">
      <div class="adm-btns"><a href="#admin/new" class="btn primary">＋ イベント</a><a href="#admin/news/new" class="btn primary">＋ 祭りの進捗</a></div>
      ${recent.length ? recent.map((ev) => `
      <article class="event adm${ev.date && ev.date < t ? ' past' : ''}">
        <div class="ev-head"><span class="eyebrow">${esc(ev.type || 'イベント')}${ev.date && ev.date < t ? '・終了' : ''}</span>${ev.published ? '<span class="pill a-yes">公開中</span>' : '<span class="pill">非公開</span>'}</div>
        <div class="ev-date"><span class="num big">${md(ev.date)}</span><span>${wday(ev.date)}</span></div>
        <h2>${esc(ev.title)}</h2>
        <p class="sub">${[ev.start, ev.venue].filter(Boolean).map(esc).join(' ／ ')}${ev.deadline ? `<br>回答締切 ${mdw(ev.deadline)}` : ''}</p>
        <div class="counts${ev.guests ? ' five' : ''}">
          <div><b class="num">${ev.yes.length}</b><small>参加</small></div>
          ${ev.guests ? `<div><b class="num">${ev.guestCount}</b><small>ゲスト</small></div>` : ''}
          <div><b class="num">${ev.maybe.length}</b><small>未定</small></div>
          <div><b class="num">${ev.no.length}</b><small>不参加</small></div>
          <div class="warn"><b class="num">${ev.none.length}</b><small>未回答</small></div>
        </div>
        ${list('参加', 'yes', ev.yes)}${ev.guests ? guestList(ev) : ''}${list('未定', 'maybe', ev.maybe)}${list('不参加', 'no', ev.no)}${list('未回答', 'none', ev.none)}
        <a href="#admin/${encodeURIComponent(ev.eventId)}" class="btn outline">${ev.date && ev.date < t ? '写真・レポートを編集' : '編集する'}</a>
      </article>`).join('') : '<section class="empty">直近のイベントはありません。</section>'}
      ${later.length ? `<details class="who"><summary><span>その先のイベント</span><b>${later.length}</b></summary>
        <ul class="adm-list">${later.map((ev) => `<li><a href="#admin/${encodeURIComponent(ev.eventId)}"><span class="num">${ev.date.replace(/-/g, '.')}</span>${esc(ev.title)}${ev.published ? '' : '<span class="pill">非公開</span>'}</a></li>`).join('')}</ul></details>` : ''}
      ${older.length ? `<details class="who"><summary><span>それより前のイベント</span><b>${older.length}</b></summary>
        <ul class="adm-list">${older.map((ev) => `<li><a href="#admin/${encodeURIComponent(ev.eventId)}"><span class="num">${ev.date.replace(/-/g, '.')}</span>${esc(ev.title)}</a></li>`).join('')}</ul></details>` : ''}
      <a href="#admin/members" class="arch-link"><span><span class="eyebrow">ENGAGEMENT</span><b>メンバーの関わり</b><small>参加回数・回答の早さ・紹介・ポイント</small></span><span aria-hidden="true">→</span></a>
      <section class="block">
        <div class="eyebrow">PROGRESS</div>
        <h2>祭りの進捗の投稿</h2>
        ${N.length ? `<ul class="adm-list">${N.map((n) => `<li><a href="#admin/news/${encodeURIComponent(n.id)}"><span class="num">${n.date.replace(/-/g, '.')}</span>${esc(n.title)}${n.published ? '' : '<span class="pill">非公開</span>'}</a></li>`).join('')}</ul>` : '<p class="sub">まだ投稿はありません。</p>'}
      </section>
      <p class="sub">ランクの変更や紹介者の修正は、スプレッドシートの「メンバー」シートで行います。</p>
    </main>`;
  }

  function viewAdminEdit(id) {
    const isNew = id === 'new';
    const ev = isNew ? { type: '交流会', published: true } : ((S.admin && S.admin.events) || []).find((e) => e.eventId === id);
    if (!ev) return `${demoBar()}<header class="pagehead"><a href="#admin" class="back">← 運営へ戻る</a><h1>見つかりません</h1></header>`;
    const types = ['交流会', '定例会', '勉強会', '祭りの準備', 'その他'];
    return `${demoBar()}
    <header class="pagehead"><a href="#admin" class="back">← 運営へ戻る</a><span class="eyebrow">ADMIN</span><h1>${isNew ? 'イベントを追加' : 'イベントを編集'}</h1></header>
    <main class="main">
      <form id="eform" class="form" novalidate data-id="${isNew ? '' : esc(ev.eventId)}">
        <label class="field"><span>種類</span>
          <select id="e_type">${types.concat(types.indexOf(ev.type) < 0 && ev.type ? [ev.type] : []).map((t) => `<option${t === ev.type ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <label class="field"><span>タイトル <em>必須</em></span><input id="e_title" value="${esc(ev.title || '')}" placeholder="例：FNV 交流会"></label>
        <label class="field"><span>開催日 <em>必須</em></span><input id="e_date" type="date" value="${esc(ev.date || '')}"></label>
        <label class="field"><span>開始時刻 <i>任意</i></span><input id="e_start" value="${esc(ev.start || '')}" placeholder="例：19:30〜（空欄なら表示しません）"></label>
        <label class="field"><span>場所 <i>任意</i></span><input id="e_venue" value="${esc(ev.venue || '')}" placeholder="例：天神（会場は個別にご連絡します）"></label>
        <label class="field"><span>告知文 <i>任意</i></span><textarea id="e_note" rows="5" placeholder="テーマや内容、持ち物など">${esc(ev.note || '')}</textarea></label>
        <label class="field"><span>回答締切 <i>空欄なら開催日の6日前</i></span><input id="e_deadline" type="date" value="${esc(ev.deadline || '')}"></label>
        <label class="check"><input id="e_pub" type="checkbox" ${ev.published ? 'checked' : ''}><span>公開する（チェックを外すと会員には表示されません）</span></label>
        <div class="sep"><span class="eyebrow">AFTER THE EVENT</span><p class="sub">終わったあとに書くと「過去のイベント」に載ります。</p></div>
        <label class="field"><span>当日のレポート <i>任意</i></span><textarea id="e_report" rows="5" placeholder="何人集まったか、どんな話が出たか、次につながること">${esc(ev.report || '')}</textarea></label>
        <div class="field"><span>写真 <i>8枚まで</i></span>${photoPicker('e_photos', ev.photos || [], 8)}</div>
        <p class="err" id="eerr" hidden></p>
        <button class="btn primary wide" type="submit">${isNew ? '追加する' : '保存する'}</button>
      </form>
    </main>`;
  }

  function bindEventForm() {
    const f = document.getElementById('eform');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = (id) => document.getElementById(id).value.trim();
      const date = v('e_date');
      let deadline = v('e_deadline');
      if (!deadline && date) { const d = parseDate(date); d.setDate(d.getDate() - 6); deadline = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
      const event = { eventId: f.dataset.id || '', type: v('e_type'), title: v('e_title'), date, start: v('e_start'), venue: v('e_venue'), note: document.getElementById('e_note').value.trim(), deadline, published: document.getElementById('e_pub').checked,
        report: document.getElementById('e_report').value.trim(), photos: pickerValues('e_photos') };
      const err = document.getElementById('eerr');
      if (!event.title || !event.date) { err.textContent = 'タイトルと開催日を入力してください'; err.hidden = false; return; }
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = '保存中…';
      try {
        take(await API.call('adminSaveEvent', { event }));
        toast(event.eventId ? 'イベントを保存しました' : 'イベントを追加しました');
        location.hash = '#admin';
      } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; btn.textContent = '保存する'; }
    });
  }

  // 写真の選択（既存のURLと、新しく選んだ画像の dataURL を並べて持つ）
  function photoPicker(id, urls, max) {
    return `<div class="picker" id="${id}" data-max="${max}">
      ${urls.map((u) => pickItem(u)).join('')}
      <label class="pick-add"${urls.length >= max ? ' hidden' : ''}>＋<input type="file" accept="image/*" ${max > 1 ? 'multiple' : ''} hidden></label>
    </div>`;
  }
  function pickItem(u) { return `<span class="pick" data-src="${esc(u)}"><img src="${esc(u)}" alt=""><button type="button" data-act="unpick" aria-label="この写真を外す">×</button></span>`; }
  function pickerValues(id) { return Array.from(document.querySelectorAll(`#${id} .pick`)).map((x) => x.dataset.src); }
  function bindPicker(id) {
    const box = document.getElementById(id);
    if (!box) return;
    const add = box.querySelector('.pick-add');
    const max = Number(box.dataset.max);
    const sync = () => { add.hidden = box.querySelectorAll('.pick').length >= max; };
    add.querySelector('input').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      for (const f of files) {
        if (box.querySelectorAll('.pick').length >= max) break;
        try { add.insertAdjacentHTML('beforebegin', pickItem(await toJpeg(f, 1080, false))); } catch (ex) { toast('画像を読み込めませんでした'); }
      }
      e.target.value = ''; sync();
    });
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act=unpick]');
      if (b) { e.stopPropagation(); b.parentElement.remove(); sync(); }
    });
  }

  // ---------- 運営: メンバーの関わり ----------
  const SORTS = { points: 'ポイント', yes: '参加の回答', guests: '誘ったゲスト', invites: '紹介人数', none: '未回答', lead: '回答の早さ', rank: 'ランク' };
  function viewAdminMembers() {
    const list = ((S.admin && S.admin.members) || []).slice();
    const miss = (S.admin && S.admin.unmatched) || [];
    const k = ui.msort || 'points';
    const val = (m) => k === 'lead' ? (m.leadDays == null ? -99 : m.leadDays) : k === 'rank' ? rankLv(m.rank) : Number(m[k] || 0);
    list.sort((a, b) => val(b) - val(a) || rankLv(b.rank) - rankLv(a.rank));
    const stat = (n, l, warn) => `<div${warn ? ' class="warn"' : ''}><b class="num">${n}</b><small>${l}</small></div>`;
    return `${demoBar()}
    <header class="pagehead"><a href="#admin" class="back">← 運営へ戻る</a><span class="eyebrow">ENGAGEMENT</span><h1>メンバーの関わり</h1><p>運営だけに表示されています。ランク見直しの材料にしてください。</p></header>
    <main class="main">
      <label class="field"><span>並び替え</span><select id="msort">${Object.keys(SORTS).map((x) => `<option value="${x}"${x === k ? ' selected' : ''}>${SORTS[x]}の多い順</option>`).join('')}</select></label>
      ${miss.length ? `<section class="block"><h2 class="sm">紹介者の名前が合っていない人</h2><p class="sub">${miss.map((m) => `${esc(m.name)}さん（紹介者「${esc(m.referrer)}」）`).join('<br>')}</p><p class="sub">紹介した人の数に入っていません。「メンバー」シートの紹介者を、メンバー一覧の氏名と同じ書き方に直すと入ります。</p></section>` : ''}
      ${list.length ? list.map((m) => `
      <article class="eng">
        <div class="eng-head">
          <span class="frame r${rankLv(m.rank)}">${avatar(m, 'eng-ph')}</span>
          <div class="eng-who"><b>${esc(m.name)}</b><small>${esc(m.rank)}${m.joinedAt ? '・' + esc(m.joinedAt) + '入会' : ''}</small></div>
          <div class="eng-pt"><b class="num">${Number(m.points || 0)}</b><small>pt</small></div>
        </div>
        ${m.candidate ? `<p class="cand">「${esc(m.candidate)}」へのランクアップ候補です</p>` : ''}
        <div class="counts ${m.guests === undefined ? 'five' : 'six'}">
          ${stat(m.yes, '参加')}${m.guests === undefined ? '' : stat(m.guests, 'ゲスト')}${stat(m.maybe, '未定')}${stat(m.no, '不参加')}${stat(m.none, '未回答', m.none > 0)}${stat(m.invites, '紹介')}
        </div>
        <p class="sub">${m.leadDays == null ? 'まだ回答はありません' : `回答は平均で締切の <b>${m.leadDays}日前</b>`}${m.lastYes ? `　最後の参加 ${md(m.lastYes)}` : ''}<br>ポイント内訳：自動 ${Number(m.autoPoints || 0)}／手入力 ${Number(m.manualPoints || 0)}</p>
      </article>`).join('') : '<section class="empty">まだメンバーがいません。</section>'}
      <section class="block soft">
        <div class="eyebrow">NOTE</div>
        <ul class="ways">
          <li>数字は、登録してから締切が来たイベントだけで数えています</li>
          <li>「参加」は出欠の回答です。当日来たかどうかは、チェックイン機能を入れると分かるようになります</li>
          <li>ポイントは「自動」と「手入力」の合計です。自動分は、運営タブを開いたときにスプレッドシートの「ポイント（自動）」シートへ書き出されます</li>
          <li>何に何点つけるかは「ポイントルール」シートで変えられます（0にするとそのルールは止まります）。変えると過去の分も新しい点数で計算し直します</li>
          <li>担当チームや無断欠席などは「ポイント記録」シートに、日付・氏名・内容・ポイントを書いてください</li>
          <li>ランクは自動では変わりません。候補を見て、メンバーシートの「ランク」を変えてください</li>
        </ul>
      </section>
    </main>`;
  }

  function viewAdminNews(id) {
    const isNew = id === 'new';
    const n = isNew ? { type: '祭りの進捗', date: ymdOf(new Date()), published: true, body: '', image: '' } : ((S.admin && S.admin.news) || []).find((x) => x.id === id);
    if (!n) return `${demoBar()}<header class="pagehead"><a href="#admin" class="back">← 運営へ戻る</a><h1>見つかりません</h1></header>`;
    const types = ['祭りの進捗', 'お知らせ'];
    return `${demoBar()}
    <header class="pagehead"><a href="#admin" class="back">← 運営へ戻る</a><span class="eyebrow">ADMIN</span><h1>${isNew ? '祭りの進捗を投稿' : '投稿を編集'}</h1></header>
    <main class="main">
      <form id="nform" class="form" novalidate data-id="${isNew ? '' : esc(n.id)}">
        <label class="field"><span>種類</span><select id="n_type">${types.map((t) => `<option${t === n.type ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field"><span>日付 <em>必須</em></span><input id="n_date" type="date" value="${esc(n.date)}"></label>
        <label class="field"><span>タイトル <em>必須</em></span><input id="n_title" value="${esc(n.title || '')}" placeholder="例：会場の候補が決まりました"></label>
        <label class="field"><span>本文 <i>任意</i></span><textarea id="n_body" rows="7" placeholder="決まったこと、次にやること、手伝ってほしいこと">${esc(n.body)}</textarea></label>
        <div class="field"><span>画像 <i>1枚まで</i></span>${photoPicker('n_image', n.image ? [n.image] : [], 1)}</div>
        <label class="check"><input id="n_pub" type="checkbox" ${n.published ? 'checked' : ''}><span>公開する（チェックを外すと会員には表示されません）</span></label>
        <p class="err" id="nerr" hidden></p>
        <button class="btn primary wide" type="submit">${isNew ? '投稿する' : '保存する'}</button>
      </form>
    </main>`;
  }
  function bindNewsForm() {
    const f = document.getElementById('nform');
    bindPicker('n_image');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = (id) => document.getElementById(id).value.trim();
      const news = { id: f.dataset.id || '', type: v('n_type'), date: v('n_date'), title: v('n_title'), body: document.getElementById('n_body').value.trim(), image: pickerValues('n_image')[0] || '', published: document.getElementById('n_pub').checked };
      const err = document.getElementById('nerr');
      if (!news.title || !news.date) { err.textContent = '日付とタイトルを入力してください'; err.hidden = false; return; }
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = '保存中…';
      try {
        take(await API.call('adminSaveNews', { news }));
        toast(news.id ? '投稿を保存しました' : '投稿しました');
        location.hash = '#admin';
      } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; btn.textContent = '保存する'; }
    });
  }

  function openMember(id) {
    const m = S.members.find((x) => String(x.id) === String(id));
    if (!m) return;
    const sns = /^https?:\/\//.test(m.sns || '') ? `<a class="link" href="${esc(m.sns)}" target="_blank" rel="noopener">${esc(m.sns)}</a>` : esc(m.sns);
    openSheet(`${esc(m.name)}さんのプロフィール`, `
        <div class="md-top">
          <span class="frame md-frame r${rankLv(m.rank)}">${avatar(m, 'md-ph')}<span class="mt-rank">${esc(m.rank || 'ルーキー')}</span></span>
          <h2 class="md-name">${esc(m.name)}</h2>
          <p class="md-org">${esc([m.company, m.title].filter(Boolean).join('・'))}</p>
          ${m.joinedAt ? `<p class="md-since">${esc(m.joinedAt)} 入会</p>` : ''}
        </div>
        <section><div class="eyebrow dk">ABOUT</div><p>${esc(m.bio).replace(/\n/g, '<br>') || '—'}</p></section>
        ${m.interests ? `<section><div class="eyebrow dk">つながりたい分野</div><p>${esc(m.interests)}</p></section>` : ''}
        ${m.sns ? `<section><div class="eyebrow dk">HP・SNS</div><p>${sns}</p></section>` : ''}
        <section><div class="eyebrow dk">INVITED</div><p><span class="num">${Number(m.inviteCount || 0)}</span> 名を紹介</p></section>`);
  }
  function openSheet(label, inner) {
    $sheet.innerHTML = `
      <div class="sheet-bg" data-act="closeSheet"></div>
      <div class="sheet-in" role="dialog" aria-modal="true" aria-label="${label}">
        <div class="grab"></div>
        <button class="x" data-act="closeSheet" aria-label="閉じる">×</button>
        ${inner}
      </div>`;
    $sheet.hidden = false;
    document.body.classList.add('noscroll');
  }
  function closeSheet() { $sheet.hidden = true; $sheet.innerHTML = ''; document.body.classList.remove('noscroll'); }

  // ---------- 描画とルーティング ----------
  function route() { return (location.hash || '#home').slice(1); }
  function loading(msg) { return `<div class="boot"><img src="assets/icon.png" alt="" width="72" height="72"><p>${msg}</p></div>`; }
  // 運営の一覧は、運営タブを開いたときだけ読む
  async function loadAdmin() {
    if (ui.adminLoading) return;
    ui.adminLoading = true;
    try {
      if (boot) await boot;
      if (!S.admin) take(await API.call('admin'));
    } catch (e) { toast(e.message); location.hash = '#home'; }
    finally { ui.adminLoading = false; render(); }
  }
  function render() {
    const at = route();
    if (S.me && S.me.isAdmin && at.indexOf('admin') === 0 && !S.admin) { $app.innerHTML = loading('運営の情報を読み込み中…') + nav('admin'); loadAdmin(); return; }
    if (S.stale && at === 'profile') { $app.innerHTML = loading('読み込み中…'); return; }
    draw();
    if (S.stale) $app.insertAdjacentHTML('beforeend', S.syncError
      ? '<button class="sync err-s" data-act="reload">前回の表示です。タップして読み込み直す</button>'
      : '<div class="sync">最新の情報に更新中…</div>');
  }
  // 裏で最新に入れ替わったときも、入力中の欄からカーソルを外さない
  function rerender() {
    const a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
    render();
    const b = id && document.getElementById(id);
    if (b) { b.focus(); try { b.setSelectionRange(pos, pos); } catch (e) {} }
  }
  function draw() {
    if (!S.me) { $app.innerHTML = viewProfile(true); bindForm(true); return; }
    const r = route();
    if (r === 'admin/members' && S.me.isAdmin) {
      $app.innerHTML = viewAdminMembers() + nav('admin');
      document.getElementById('msort').addEventListener('change', (e) => { ui.msort = e.target.value; render(); });
      return;
    }
    if (r.indexOf('admin/news/') === 0 && S.me.isAdmin) {
      $app.innerHTML = viewAdminNews(decodeURIComponent(r.slice(11)));
      if (document.getElementById('nform')) bindNewsForm();
      return;
    }
    if (r.indexOf('admin/') === 0 && S.me.isAdmin) {
      $app.innerHTML = viewAdminEdit(decodeURIComponent(r.slice(6)));
      if (document.getElementById('eform')) { bindEventForm(); bindPicker('e_photos'); }
      return;
    }
    const views = { home: viewHome, events: viewEvents, members: viewMembers, me: viewMe, news: viewNews, archive: viewArchive, profile: () => viewProfile(false) };
    if (S.me.isAdmin) views.admin = viewAdmin;
    const v = views[r] ? r : 'home';
    const tab = { news: 'home', archive: 'events' }[v] || v;
    $app.innerHTML = views[v]() + (v === 'profile' ? '' : nav(tab));
    if (v === 'profile') bindForm(false);
    if (v === 'members') bindSearch();
  }
  function bindSearch() {
    const q = document.getElementById('q');
    q.addEventListener('input', () => {
      ui.query = q.value;
      const pos = q.selectionStart;
      render();
      const q2 = document.getElementById('q'); q2.focus(); q2.setSelectionRange(pos, pos);
    });
  }
  function bindForm(first) {
    const f = document.getElementById('pform');
    let photoData = '';
    document.getElementById('f_photo').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        photoData = await toJpeg(file, 1200, true);
        const cur = document.getElementById('ph_img');
        const img = document.createElement('img'); img.id = 'ph_img'; img.src = photoData; img.alt = '';
        cur.replaceWith(img);
      } catch (ex) { toast('画像を読み込めませんでした'); }
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = (id) => document.getElementById(id).value.trim();
      const profile = { name: v('f_name'), company: v('f_company'), title: v('f_title'), bio: v('f_bio'), interests: v('f_interests'), sns: v('f_sns'),
        turningPoint: v('f_turn'), passion: v('f_passion') };
      const festEl = document.getElementById('f_fest');
      if (festEl) profile.festival = festEl.value.trim();
      const refEl = document.getElementById('f_ref');
      if (refEl) profile.referrer = refEl.value.trim();
      const miss = [['name', '氏名'], ['company', '会社名・学校名'], ['title', '役職・学年'], ['bio', '事業内容・自己紹介']].filter(([k]) => !profile[k]).map(([, l]) => l);
      const err = document.getElementById('ferr');
      if (miss.length) { err.textContent = `${miss.join('、')}を入力してください`; err.hidden = false; return; }
      ui.busy = true; f.querySelector('button[type=submit]').disabled = true;
      try {
        take(await API.call('saveProfile', { profile, pictureUrl: (API.lineProfile() || {}).pictureUrl || '', photoData }));
        toast(first ? '登録しました。ようこそFNVへ！' : 'プロフィールを保存しました');
        location.hash = first ? '#home' : '#me';
      } catch (ex) {
        err.textContent = ex.message; err.hidden = false;
      } finally { ui.busy = false; render(); }
    });
  }

  // 画像を JPEG (dataURL) に縮める。square なら中央で正方形に切り抜く
  function toJpeg(file, size, square) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const W = img.naturalWidth, H = img.naturalHeight;
        const c = document.createElement('canvas');
        if (square) {
          const s = Math.min(W, H), out = Math.min(size, s);
          c.width = out; c.height = out;
          c.getContext('2d').drawImage(img, (W - s) / 2, (H - s) / 2, s, s, 0, 0, out, out);
        } else {
          const k = Math.min(1, size / Math.max(W, H));
          c.width = Math.round(W * k); c.height = Math.round(H * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        }
        URL.revokeObjectURL(url);
        // 保存できる上限（約1.5MB）を超えないよう、細かい写真だけ画質を少し下げる
        let q = square ? 0.85 : 0.8, out = c.toDataURL('image/jpeg', q);
        while (out.length > 1800000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('load')); };
      img.src = url;
    });
  }

  async function sendAnswer(eventId, answer) {
    const guests = answer === 'yes' && ui.guest ? guestData() : undefined;
    ui.busy = true; render();
    try {
      take(await API.call('answer', { eventId, answer, guests }));
      toast(`「${ANS[answer]}」で回答しました`);
    } catch (e) { toast(e.message); }
    finally { ui.busy = false; ui.confirming = null; ui.guest = null; render(); }
  }
  async function sendGuests(eventId) {
    const guests = guestData();
    ui.busy = true; render();
    try {
      take(await API.call('setGuests', { eventId, guests }));
      ui.guest = null;
      toast(guests.count ? `一緒に来る人を${guests.count}名にしました` : '一緒に来る人を0名にしました');
    } catch (e) { toast(e.message); }
    finally { ui.busy = false; render(); }
  }

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'answer') {
      if (el.dataset.ans === 'yes') { if (S.events.some((x) => x.eventId === el.dataset.ev && x.myAnswer === 'yes')) return; ui.confirming = el.dataset.ev; ui.guest = { ev: '', list: [] }; render(); }
      else sendAnswer(el.dataset.ev, el.dataset.ans);
    } else if (act === 'confirmYes') sendAnswer(el.dataset.ev, 'yes');
    else if (act === 'cancelYes') { ui.confirming = null; ui.guest = null; render(); }
    else if (act === 'guestAdd') { if (ui.guest && ui.guest.list.length < GUEST_MAX) { ui.guest.list.push(''); render(); const box = document.getElementById(`g_name_${ui.guest.list.length - 1}`); if (box) box.focus(); } }
    else if (act === 'guestDel') { if (ui.guest) { ui.guest.list.splice(Number(el.dataset.i), 1); render(); } }
    else if (act === 'editGuests') { const ev = S.events.find((x) => x.eventId === el.dataset.ev); const list = guestSlots(ev && ev.myGuests); ui.confirming = null; ui.guest = { ev: el.dataset.ev, list: list.length ? list : [''] }; render(); }
    else if (act === 'cancelGuests') { ui.guest = null; render(); }
    else if (act === 'saveGuests') sendGuests(el.dataset.ev);
    else if (act === 'reload') location.reload();
    else if (act === 'openMember') openMember(el.dataset.id);
    else if (act === 'closeSheet') closeSheet();
    else if (act === 'invite') openInvite();
    else if (act === 'shareInvite') shareInvite();
    else if (act === 'copyInvite') copyInvite();
    else if (act === 'openNews') openNews(el.dataset.id);
    else if (act === 'zoom') openSheet('写真', `<img class="sheet-img full" src="${esc(el.dataset.src)}" alt="">`);
  });
  document.addEventListener('input', (e) => { if (e.target.dataset.guest && ui.guest) ui.guest.list[Number(e.target.dataset.guest)] = e.target.value; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$sheet.hidden) closeSheet(); });
  window.addEventListener('hashchange', () => { ui.preview = null; ui.confirming = null; ui.guest = null; render(); window.scrollTo(0, 0); });

  // サーバーが古い版でも画面が止まらないよう、足りない項目を空で補う
  function fill(d) { return Object.assign({ members: [], events: [], archive: [], news: [] }, d); }
  const rawCall = API.call;
  // 運営の保存以外は軽い返事（lite）でもらう。古いGASは lite を無視するだけで、今までどおり動く
  const LITE = ['bootstrap', 'saveProfile', 'answer', 'setGuests'];
  let sent = 0, taken = 0;
  API.call = async (a, d) => {
    const n = ++sent;
    const res = fill(await rawCall(a, LITE.indexOf(a) >= 0 ? Object.assign({ lite: true }, d) : d));
    res.seq = n;
    return res;
  };
  // 返事を画面のデータにする。後から送った操作の返事がもう入っていたら、古いほうは捨てる
  function take(d) {
    if (d.seq < taken) return;
    taken = d.seq; S = d; saveCache();
  }

  // 前回の表示を端末に残し、次に開いたときに先に見せる（同じLINEの人のときだけ）
  const CACHE = 'fnv_last', CACHE_DAYS = 14;
  function saveCache() {
    if (S.demo) return;
    try {
      if (!S.me || !API.userId()) { localStorage.removeItem(CACHE); return; }
      const data = Object.assign({}, S); delete data.admin; delete data.seq;
      localStorage.setItem(CACHE, JSON.stringify({ user: API.userId(), at: Date.now(), data }));
    } catch (e) { /* 残せない端末では、毎回読み込む */ }
  }
  function readCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c && c.data && c.data.me && c.user === API.userId() && Date.now() - c.at < CACHE_DAYS * 86400000) return fill(c.data);
    } catch (e) {}
    return null;
  }
  let boot = null;

  async function start() {
    try {
      await API.initLiff();
      const last = API.DEMO ? null : readCache();
      boot = API.call('bootstrap').then(take);
      if (!last) { await boot; render(); return; }
      if (!taken) { S = last; S.stale = true; render(); }
      try { await boot; }
      catch (e) { if (S.stale) { S.syncError = true; rerender(); } return; }
      finally { boot = null; }
      rerender();
    } catch (e) {
      $app.innerHTML = `<div class="boot"><img src="assets/icon.png" alt="" width="72" height="72"><p>読み込みに失敗しました</p><small>${esc(e.message)}</small><button class="btn primary" onclick="location.reload()">もう一度読み込む</button></div>`;
    }
  }
  start();
})();
