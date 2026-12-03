// RPS 10 — 2v2 team mode ("Crossfire"): the team room, the match screen and its end screen.
// Like 1v1, it only ever shows what the server's views send: your cards, your teammate's cards and locked card,
// the other team's card counts, and every card once a round is revealed.
import './team.css';
import { KINDS, face, mini } from './art';
import { avatarHtml } from './catalog';
import { sfx, setTrack } from './sfx';
import { vibrate, burstAt } from './fx';

type Helpers = {
  conn: () => any;
  call: (name: string, args?: any) => Promise<boolean>;
  toast: (msg: string, kind?: string) => void;
  show: (id: string) => void;
  showing: (id: string) => boolean;
  toLobby: () => void;
  esc: (s: any) => string;
  share: (text: string, button: any, url?: string) => void;
  siteUrl: () => string;
};
let h: Helpers;
const $ = (id: string) => document.getElementById(id) as any;
const first = <T,>(it: Iterable<T>): T | undefined => { for (const x of it) return x; return undefined; };
const NONE = -2;
const kindOf = (k: number) => (k >= 0 ? KINDS[k]! : '');
const SIGNALS = ['Go rock', 'Go paper', 'Go scissors', 'Save your 4s', 'Cover me', 'Nice!', 'Sorry', 'gg'];
const COLORS: Record<string, string[]> = { rock: ['#ffb25b', '#f0602a'], paper: ['#6fe0ff', '#2a83f0'], scissors: ['#ff7ac0', '#c62a8c'] };
const BOT_TAG = '<i class="tBot">BOT</i>';
export const teamLink = (code: string) => `${h.siteUrl()}?team=${code}`;

// ---------- screens, added once ----------
const HTML = `
<section class="screen" id="scrTeamRoom">
  <div class="center tRoom">
    <h2>Team room</h2>
    <div class="code" id="trCode"></div>
    <div class="muted" id="trSub">Send this code to your friends</div>
    <div class="linkRow" id="trLinkRow"><span id="trLink"></span><button class="link" id="trCopy" type="button">Copy</button></div>
    <div class="trTeams" id="trTeams"></div>
    <small class="muted trNote">Tap an empty seat to move. The host starts; empty seats become bots.</small>
    <div class="trFriends hide" id="trFriends"></div>
    <button class="btn primary" id="trShare" type="button">Send invite link</button>
    <button class="btn gold" id="trStart" type="button">Start</button>
    <button class="btn ghost" id="trLeave" type="button">Leave room</button>
  </div>
</section>

<section class="screen" id="scrTeam">
  <div class="tmWrap">
    <div class="gTop">
      <span class="tmModeTag" id="tmMode"></span>
      <div class="gRound"><small id="tmRoundLbl">ROUND</small><b><span id="tmRound">1</span> / <span id="tmTotal">10</span></b></div>
      <button class="gBtn x" id="tmExit" type="button"><span data-ticon="exit"></span><span class="gl">Exit</span></button>
    </div>
    <div class="tmScore">
      <div class="tsSide us"><small>Your team</small><b id="tmUsNames"></b></div>
      <div class="tsPts"><span class="pts" id="tmUs">0</span><i>–</i><span class="pts them" id="tmThem">0</span></div>
      <div class="tsSide them"><small>Them</small><b id="tmThemNames"></b></div>
      <div class="rounds" id="tmPips"></div>
    </div>
    <div class="tmMp hide" id="tmMp"></div>
    <div class="tmOpps" id="tmOpps"></div>
    <div class="tmTable" id="tmTable"></div>
    <div class="tmMate" id="tmMate"></div>
    <div class="tmHint" id="tmHint"></div>
    <div class="hand tmHand" id="tmHand"></div>
    <div class="tmBar">
      <button class="btn ghost" id="tmTalkBtn" type="button">Team talk</button>
      <button class="btn action" id="tmAction" type="button">Ready</button>
    </div>
  </div>
</section>

<div class="overlay hide" id="teamModal">
  <div class="modal">
    <h2>Play 2v2</h2>
    <p class="muted">Make a team room and send friends the code, or enter theirs.</p>
    <button class="btn primary" id="tmCreate" type="button">Create a team room</button>
    <div class="or"><span>or join one</span></div>
    <form class="row" id="tmJoinForm">
      <input id="tmJoinCode" placeholder="CODE" maxlength="5" autocapitalize="characters" autocomplete="off" spellcheck="false">
      <button class="btn ghost" type="submit">Join</button>
    </form>
    <div class="err" id="tmModalErr"></div>
    <button class="link" id="tmModalClose" type="button">Close</button>
  </div>
</div>

<div class="overlay hide" id="tmIntro">
  <div class="modal introModal tIntro">
    <div class="inFound" id="tiTitle">TEAMS FOUND</div>
    <span class="inMode">CROSSFIRE · 2V2</span>
    <div class="tiVs"><div class="tiTeam us" id="tiUs"></div><span class="inVsT">VS</span><div class="tiTeam them" id="tiThem"></div></div>
    <div class="tiRule">Your card fights <b>both</b> of theirs. Win all 4 match-ups for <b>+2</b>. The last round counts <b>×2</b>.</div>
    <div class="inCount" id="tiCount">3</div>
  </div>
</div>

<div class="overlay hide" id="tmEnd">
  <div class="modal endModal tEnd">
    <h2 id="teTitle"></h2>
    <div class="endScore"><div><b id="teUs">0</b><small id="teUsNames">Your team</small></div><i>–</i><div><b id="teThem">0</b><small id="teThemNames">Them</small></div></div>
    <div class="endChips" id="teChips"></div>
    <div class="teSeats" id="teSeats"></div>
    <div class="rmNote" id="teNote"></div>
    <div class="endMain"><button class="btn gold" id="teRematch" type="button">Rematch</button></div>
    <button class="link endHome" id="teBack" type="button">Back to lobby</button>
  </div>
</div>

<div class="overlay hide" id="tmLeaveAsk">
  <div class="modal">
    <h2>Leave the match?</h2>
    <p class="muted">A bot plays your cards so your teammate can finish. It counts as a loss and a quit on your record.</p>
    <button class="btn danger" id="tmLeaveYes" type="button">Leave match</button>
    <button class="btn ghost" id="tmLeaveNo" type="button">Stay</button>
  </div>
</div>

<div class="overlay hide" id="tmTalk">
  <div class="modal tTalk">
    <h2>Team talk</h2>
    <p class="muted">Only your teammate sees these.</p>
    <div class="ttGrid" id="ttGrid"></div>
    <button class="link" id="ttClose" type="button">Close</button>
  </div>
</div>
`;

const EXIT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14 M10 8l-4 4 4 4 M6 12h10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- state ----------
let phaseKey = '', localDeadline = 0, tick: any = 0;
let dismissed = '';          // a finished match whose end screen was closed
let localSel = '';           // the card you tapped, before the server confirms it
let lockPending = '';        // "gameId:round" while your lock-in is on its way
let lastBanner = '', lastReveal = '', lastIntro = '', lastEnd = '', lastDeal = '', talkSeen = 0n, lastCount = -1;
let pendingTeam: string | null = null;
let invited = new Set<string>();

/** Reads ?team=CODE from an invite link (and removes it so a refresh doesn't join again). */
function readLink() {
  const params = new URLSearchParams(location.search);
  const code = (params.get('team') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (params.has('team')) {
    params.delete('team');
    const q = params.toString();
    history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
  }
  return /^[A-Z0-9]{5}$/.test(code) ? code : null;
}

export function initTeam(helpers: Helpers) {
  h = helpers;
  pendingTeam = readLink();
  document.body.insertAdjacentHTML('beforeend', HTML);
  document.querySelectorAll<HTMLElement>('[data-ticon="exit"]').forEach(el => { el.innerHTML = EXIT_SVG; });
  // the popup
  $('tmModalClose').onclick = () => $('teamModal').classList.add('hide');
  $('tmCreate').onclick = async () => { if (await h.call('createTeamRoom')) $('teamModal').classList.add('hide'); };
  $('tmJoinCode').addEventListener('input', () => { const el = $('tmJoinCode'); el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('tmJoinForm').onsubmit = async (e: Event) => {
    e.preventDefault();
    $('tmModalErr').textContent = '';
    const code = $('tmJoinCode').value.trim();
    if (!code) { $('tmModalErr').textContent = 'Enter the 5-letter room code'; return; }
    if (await h.call('joinTeamRoom', { code })) { $('teamModal').classList.add('hide'); $('tmJoinCode').value = ''; }
  };
  // the team room
  $('trCopy').onclick = async () => {
    const link = teamLink($('trCode').dataset.code);
    try { await navigator.clipboard.writeText(link); $('trCopy').textContent = 'Copied!'; setTimeout(() => { $('trCopy').textContent = 'Copy'; }, 1500); }
    catch { h.toast(link); }
  };
  $('trShare').onclick = () => {
    const code = $('trCode').dataset.code;
    h.share(`Join my 2v2 team at RPS 10 ✂️ (room ${code}):`, $('trShare'), teamLink(code));
  };
  $('trStart').onclick = () => h.call('startTeamMatch');
  $('trLeave').onclick = () => h.call('leaveTeamRoom');
  $('trTeams').addEventListener('click', (e: Event) => {
    const s = (e.target as HTMLElement).closest('[data-move]') as HTMLElement | null;
    if (s) h.call('moveTeamSeat', { seat: Number(s.dataset.move) });
  });
  $('trFriends').addEventListener('click', async (e: Event) => {
    const b = (e.target as HTMLElement).closest('[data-inv]') as HTMLButtonElement | null;
    if (!b) return;
    const f = Array.from(h.conn().db.myFriends.iter() as Iterable<any>).find(x => x.identity.toHexString() === b.dataset.inv);
    if (f && await h.call('inviteToTeam', { other: f.identity })) { invited.add(b.dataset.inv!); renderRoomFriends(); h.toast(`Invited ${f.name}`); }
  });
  // the match
  $('tmExit').onclick = () => {
    const tm: any = first(h.conn().db.myTeamMatch.iter());
    if (tm && tm.over) return void closeEnd();
    $('tmLeaveAsk').classList.remove('hide');
  };
  $('tmLeaveNo').onclick = () => $('tmLeaveAsk').classList.add('hide');
  $('tmLeaveYes').onclick = async () => {
    $('tmLeaveAsk').classList.add('hide');
    if (await h.call('leaveTeamMatch')) h.toast('You left. A bot is playing your cards.');
  };
  $('tmAction').onclick = pressAction;
  $('tmHand').addEventListener('click', (e: Event) => {
    const b = (e.target as HTMLElement).closest('[data-id]') as HTMLElement | null;
    if (b) tapCard(b.dataset.id!);
  });
  $('tmTalkBtn').onclick = () => { renderTalkGrid(); $('tmTalk').classList.remove('hide'); };
  $('ttClose').onclick = () => $('tmTalk').classList.add('hide');
  $('ttGrid').addEventListener('click', async (e: Event) => {
    const b = (e.target as HTMLElement).closest('[data-sig]') as HTMLElement | null;
    if (!b) return;
    $('tmTalk').classList.add('hide');
    await h.call('sendTeamTalk', { body: b.dataset.sig });
  });
  // the end screen
  $('teRematch').onclick = () => h.call('teamRematch');
  $('teBack').onclick = closeEnd;
  // keyboard: 1-0 picks a card, Enter locks in
  addEventListener('keydown', (e: KeyboardEvent) => {
    if (!h.showing('scrTeam') || (e.target as HTMLElement)?.tagName === 'INPUT') return;
    const n = '1234567890'.indexOf(e.key);
    const cards = myHand();
    if (n >= 0 && cards[n]) tapCard(String(cards[n].id));
    else if (e.key === 'Enter') pressAction();
  });
}

export function openTeamPopup() {
  $('tmModalErr').textContent = '';
  $('teamModal').classList.remove('hide');
  setTimeout(() => $('tmJoinCode').focus(), 50);
}
export const teamPopupOpen = () => !$('teamModal').classList.contains('hide');

/** After connecting: a ?team=CODE link drops the player straight into that room. Returns a message if it failed. */
export async function joinTeamFromLink(): Promise<string | null> {
  if (!pendingTeam) return null;
  const code = pendingTeam; pendingTeam = null;
  try { await h.conn().reducers.joinTeamRoom({ code }); return null; }
  catch (e: any) {
    const m = String((e && e.message) || e || '').replace(/^.*?Error:\s*/, '');
    if (/not found/i.test(m)) return `Team room ${code} has closed. Ask your friend for a new invite.`;
    return m || 'Could not join that team room.';
  }
}

/** Draws whatever 2v2 screen applies. Returns true when it took the screen. */
export function teamSync(): boolean {
  const c = h.conn();
  const tm: any = first(c.db.myTeamMatch.iter());
  if (tm && String(tm.gameId) !== dismissed) { renderMatch(tm); return true; }
  leaveMatch();
  const room = Array.from(c.db.myTeamRoom.iter() as Iterable<any>).sort((a, b) => a.seat - b.seat);
  if (room.length) { renderRoom(room); return true; }
  invited = new Set();
  if (h.showing('scrTeamRoom') || h.showing('scrTeam')) h.toLobby();
  return false;
}
/** True while a 2v2 match is live (so the lobby doesn't start anything else). */
export const inTeamMatch = () => { const tm: any = first(h.conn().db.myTeamMatch.iter()); return !!tm && !tm.over; };

function leaveMatch() {
  for (const id of ['tmIntro', 'tmEnd', 'tmLeaveAsk', 'tmTalk']) $(id).classList.add('hide');
  if (tick) { clearInterval(tick); tick = 0; }
  phaseKey = '';
}
function closeEnd() {
  const tm: any = first(h.conn().db.myTeamMatch.iter());
  if (tm) dismissed = String(tm.gameId);
  $('tmEnd').classList.add('hide');
  h.call('leaveTeamGame');
  h.toLobby();
}

// ---------- team room ----------
function renderRoom(rows: any[]) {
  if (!h.showing('scrTeamRoom')) h.show('scrTeamRoom');
  const meRow = rows.find(r => r.isMe);
  const code = rows[0].code;
  $('trCode').innerHTML = [...code].map((ch: string) => `<span>${h.esc(ch)}</span>`).join('');
  $('trCode').dataset.code = code;
  $('trLink').textContent = teamLink(code).replace(/^https?:\/\//, '');
  const mine = meRow ? (meRow.seat < 2 ? 0 : 1) : 0;
  const bySeat = new Map(rows.map(r => [r.seat, r]));
  const seat = (s: number) => {
    const r = bySeat.get(s);
    if (!r) return `<button class="trSeat empty" type="button" data-move="${s}"><span class="trAv">+</span><span class="trNm"><b>Empty</b><small>Bot if nobody joins · tap to sit</small></span></button>`;
    const sub = [r.isHost ? 'Host' : 'Joined', r.online ? '' : 'offline'].filter(Boolean).join(' · ');
    return `<div class="trSeat${r.isMe ? ' me' : ''}${r.online ? '' : ' off'}">${avatarHtml(r.avatar, r.frame, 38)}<span class="trNm"><b>${h.esc(r.isMe ? 'You' : r.name)}</b><small>${sub}</small></span></div>`;
  };
  const col = (team: number) => `<div class="trCol ${team === mine ? 'us' : 'them'}"><span class="trLbl">${team === mine ? 'Your team' : 'Other team'}</span>${seat(team * 2)}${seat(team * 2 + 1)}</div>`;
  $('trTeams').innerHTML = col(mine) + col(1 - mine);
  const host = !!meRow?.isHost;
  const bots = 4 - rows.filter(r => r.online).length;
  $('trStart').classList.toggle('hide', !host);
  $('trStart').textContent = bots ? `Start · ${bots} bot${bots === 1 ? '' : 's'} join${bots === 1 ? 's' : ''}` : 'Start';
  $('trSub').textContent = host ? 'Send this code to your friends' : `Waiting for ${h.esc(rows.find(r => r.isHost)?.name || 'the host')} to start`;
  renderRoomFriends();
}
function renderRoomFriends() {
  const inRoom = new Set(Array.from(h.conn().db.myTeamRoom.iter() as Iterable<any>).map(r => r.name));
  const fr = Array.from(h.conn().db.myFriends.iter() as Iterable<any>).filter(f => f.state === 'friends' && f.online && !f.playing && !inRoom.has(f.name)).slice(0, 6);
  $('trFriends').classList.toggle('hide', !fr.length);
  $('trFriends').innerHTML = `<small class="trLbl">Friends online</small>` + fr.map(f => {
    const id = f.identity.toHexString(), done = invited.has(id);
    return `<div class="trFr">${avatarHtml(f.avatar, f.frame, 28)}<b>${h.esc(f.name)}</b><button class="mini${done ? ' dim' : ' go'}" type="button" data-inv="${id}"${done ? ' disabled' : ''}>${done ? 'Invited' : 'Invite'}</button></div>`;
  }).join('');
}

// ---------- the match ----------
const myHand = () => Array.from(h.conn().db.myTeamHand.iter() as Iterable<any>).filter(c => c.mine).sort((a, b) => a.pos - b.pos);
const mateCards = () => Array.from(h.conn().db.myTeamHand.iter() as Iterable<any>).filter(c => !c.mine);
const seatsByRel = () => {
  const m: Record<string, any> = {};
  for (const s of h.conn().db.myTeamSeats.iter() as Iterable<any>) m[s.rel] = s;
  return m;
};
const logRows = () => Array.from(h.conn().db.myTeamLog.iter() as Iterable<any>).sort((a, b) => a.n - b.n);
const nm = (s: any) => (s ? (s.rel === 'me' ? 'You' : s.name) : '');
const short = (s: any) => h.esc(nm(s).replace(/_bot$/, ''));

/** What an opponent can still hold, worked out the same way as "Opp has" in 1v1. */
function rangeHtml(played: number[]) {
  const fours = [0, 1, 2].filter(f => played.every((p, x) => p <= (x === f ? 4 : 3)));
  return KINDS.map((kind, k) => {
    const left = fours.map(f => (k === f ? 4 : 3) - played[k]!);
    const lo = Math.max(0, Math.min(...left)), hi = Math.max(0, Math.max(...left));
    const txt = !fours.length ? '?' : lo === hi ? String(lo) : `${lo}–${hi}`;
    return `<span class="tk${hi === 0 ? ' out' : ''}">${mini(kind)}<b>${txt}</b></span>`;
  }).join('');
}
function exactHtml(cards: any[]) {
  const n = [0, 0, 0];
  for (const c of cards) n[c.kind]! += 1;
  return KINDS.map((kind, k) => `<span class="tk${n[k] ? '' : ' out'}">${mini(kind)}<b>${n[k]}</b></span>`).join('');
}

function renderMatch(tm: any) {
  const key = `${tm.gameId}:${tm.seq}`;
  if (key !== phaseKey) {
    const now = Date.now();
    const watched = phaseKey.startsWith(`${tm.gameId}:`);
    localDeadline = watched ? now + tm.phaseMs : Math.min(now + tm.phaseMs, Math.max(now, tm.deadline.toDate().getTime()));
    phaseKey = key;
  }
  if (!h.showing('scrTeam')) { h.show('scrTeam'); }
  setTrack(tm.over ? 'lobby' : tm.round >= tm.totalRounds ? 'final' : 'match');
  if (!tick) tick = setInterval(frame, 200);
  const S = seatsByRel();
  const logs = logRows();
  const gid = String(tm.gameId);
  if (tm.phase !== 'pick') localSel = '';
  if (tm.phase !== 'pick' || S.me?.locked) lockPending = '';

  // header
  $('tmMode').textContent = tm.mode === 'teambots' ? '2v2 · vs bots' : '2v2';
  $('tmRound').textContent = String(Math.min(tm.round, tm.totalRounds));
  $('tmTotal').textContent = String(tm.totalRounds);
  $('tmRoundLbl').textContent = tm.double && !tm.over ? 'ROUND ×2' : 'ROUND';
  $('tmUs').textContent = String(tm.usScore);
  $('tmThem').textContent = String(tm.themScore);
  $('tmUsNames').innerHTML = `You + ${short(S.mate)}`;
  $('tmThemNames').innerHTML = `${short(S.oppL)} + ${short(S.oppR)}`;
  $('tmPips').innerHTML = Array.from({ length: tm.totalRounds }, (_, i) => {
    const l = logs[i];
    const cls = l ? (l.us > l.them ? 'w' : l.us < l.them ? 'l' : 'd') : i + 1 === tm.round && !tm.over ? 'now' : '';
    return `<i class="${cls}"><b>${l ? (l.us > l.them ? '+' + (l.us - l.them) : l.us < l.them ? '−' + (l.them - l.us) : '=') : i + 1}</b></i>`;
  }).join('');
  const mp = !tm.over && (tm.phase === 'banner' || tm.phase === 'pick') && (tm.matchPoint || tm.double);
  $('tmMp').classList.toggle('hide', !mp);
  if (mp) $('tmMp').textContent = tm.matchPoint ? `MATCH POINT${tm.double ? ' · this round counts ×2' : ''}` : 'FINAL ROUND · counts ×2';

  // the other team
  const played = (rel: 'oppL' | 'oppR') => { const p = [0, 0, 0]; for (const l of logs) if (l[rel] >= 0) p[l[rel]]! += 1; return p; };
  $('tmOpps').innerHTML = (['oppL', 'oppR'] as const).map(rel => {
    const s = S[rel];
    if (!s) return '';
    return `<div class="tSeat opp${s.locked ? ' locked' : ''}${s.conn ? '' : ' off'}">${avatarHtml(s.avatar, s.frame, 34)}`
      + `<span class="tsWho"><b><span class="tNm">${short(s)}</span>${s.bot ? BOT_TAG : ''}</b><small>${seatStatus(tm, s)}</small></span>`
      + `<span class="tsRange">${rangeHtml(played(rel))}</span></div>`;
  }).join('');

  // the table: your teammate's card and yours, or the reveal
  renderTable(tm, S);

  // your teammate
  const mate = S.mate;
  const lastSig = lastTalk(false);
  $('tmMate').innerHTML = mate ? `${avatarHtml(mate.avatar, mate.frame, 34)}<span class="tsWho"><b><span class="tNm">${short(mate)}</span>${mate.bot ? BOT_TAG : ''}</b><small>Your teammate · ${seatStatus(tm, mate)}</small></span>`
    + `<span class="tsRange exact">${exactHtml(mateCards())}</span>${lastSig ? `<span class="tBub">${h.esc(lastSig)}</span>` : ''}` : '';

  renderHand(tm, gid);
  renderHint(tm, S);
  renderAction(tm, S);
  renderTalkNotice();

  // moments
  if (tm.phase === 'intro' && lastIntro !== gid) { lastIntro = gid; showIntro(S, tm); }
  if (tm.phase !== 'intro') $('tmIntro').classList.add('hide');
  const bKey = `${gid}:${tm.round}`;
  if (tm.phase === 'banner' && lastBanner !== bKey) { lastBanner = bKey; showBanner(tm); }
  const rKey = `${gid}:${tm.round}`;
  if ((tm.phase === 'reveal' || tm.phase === 'result') && lastReveal !== rKey && S.me?.shown >= 0) { lastReveal = rKey; revealMoment(tm); }
  if (tm.over && lastEnd !== gid) { lastEnd = gid; showEnd(tm, S); }
  if (tm.over) renderEnd(tm, S);
  else $('tmEnd').classList.add('hide');
}

function seatStatus(tm: any, s: any) {
  if (s.left) return 'left · bot took over';
  if (!s.conn) return 'offline…';
  if (tm.phase === 'prep') return s.ready ? 'ready ✓' : 'getting ready';
  if (tm.phase === 'pick') return s.locked ? 'locked ✓' : 'picking…';
  return `${s.cards} card${s.cards === 1 ? '' : 's'} left`;
}

function renderTable(tm: any, S: any) {
  const el = $('tmTable');
  const shown = (tm.phase === 'reveal' || tm.phase === 'result') && S.me && S.me.shown >= 0;
  if (shown) {
    const sig = `rv:${tm.gameId}:${tm.round}:${tm.phase}`;
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    el.innerHTML = revealHtml(tm, S);
    return;
  }
  const mate = S.mate, me = S.me;
  const mateCard = mate && mate.lockedKind >= 0 ? face(kindOf(mate.lockedKind)) : '';
  const selId = localSel || '';
  const sel = selId ? myHand().find(c => String(c.id) === selId) : undefined;
  const meCard = me && me.lockedKind >= 0 ? face(kindOf(me.lockedKind)) : sel ? face(kindOf(sel.kind)) : '';
  const locked = !!me?.locked || lockPending === `${tm.gameId}:${tm.round}`;
  const sig = `t:${tm.phase}:${mateCard}:${meCard}:${locked}:${mate?.locked}`;
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  const slot = (cls: string, label: string, card: string, empty: string) =>
    `<div class="tmSlot ${cls}"><span class="tmLbl">${label}</span><div data-skin="${h.esc((cls === 'me' ? me : mate)?.skin || 'classic')}" class="slot${card ? '' : ' empty'}${cls === 'me' && locked ? ' mine lockedIn' : cls === 'me' && card ? ' mine' : ''}">${card || `<span class="q">${empty}</span>`}</div></div>`;
  el.innerHTML = slot('mate', mate?.locked ? `${short(mate)} locked` : short(mate), mateCard, mate?.locked ? '✓' : '?')
    + `<div class="tmClock"><b id="tmTime">VS</b></div>`
    + slot('me', locked ? 'You · locked' : 'You', meCard, '?');
}

// 4 cards in a square, a line for each match-up: green you won it, red they did, dashed a draw
function revealHtml(tm: any, S: any) {
  const P: Record<string, [number, number]> = { oppL: [62, 58], oppR: [218, 58], me: [62, 212], mate: [218, 212] };
  const col: Record<string, string> = { us: '#3ee6a0', them: '#ff5a7a', draw: '#8a84b8' };
  const beat = (a: number, b: number) => (a - b + 3) % 3 === 1;
  let lines = '', labels = '';
  for (const a of ['me', 'mate']) for (const b of ['oppL', 'oppR']) {
    const x = S[a]?.shown, y = S[b]?.shown;
    const r = x >= 0 && (y < 0 || beat(x, y)) ? 'us' : y >= 0 && (x < 0 || beat(y, x)) ? 'them' : 'draw';
    const [x1, y1] = P[a]!, [x2, y2] = P[b]!;
    lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col[r]}" stroke-width="4" stroke-linecap="round"${r === 'draw' ? ' stroke-dasharray="6 6"' : ''}/>`;
    const f = x1 === x2 ? 0.5 : a === 'me' ? 0.3 : 0.7;
    labels += `<span class="ml ${r}" style="left:${((x1 + (x2 - x1) * f) / 280) * 100}%;top:${((y1 + (y2 - y1) * f) / 280) * 100}%">${r === 'draw' ? '=' : '+1'}</span>`;
  }
  const cards = (['oppL', 'oppR', 'me', 'mate'] as const).map(rel => {
    const s = S[rel], [x, y] = P[rel]!;
    return `<div class="rc ${rel === 'me' || rel === 'mate' ? 'us' : 'them'}" style="left:${(x / 280) * 100}%;top:${(y / 280) * 100}%">`
      + `<div class="rcc" data-skin="${h.esc(s?.skin || 'classic')}">${s && s.shown >= 0 ? face(kindOf(s.shown)) : '<span class="q">–</span>'}</div><span class="rcN">${short(s)}${s?.auto ? ' · auto' : ''}</span></div>`;
  }).join('');
  const sweep = tm.sweep ? `<div class="xfire ${tm.sweep}">CROSSFIRE!<small>${tm.sweep === 'us' ? 'your team' : 'they'} won all 4 · +2${tm.double ? ' ×2' : ''}</small></div>` : '';
  return `<div class="rv"><svg viewBox="0 0 280 280" preserveAspectRatio="none">${lines}</svg>${cards}${labels}${sweep}</div>`
    + `<div class="rvSum"><span class="us">+${tm.usLast} your team</span><span class="them">+${tm.themLast} them</span></div>`;
}

let handSig = '';
function renderHand(tm: any, gid: string) {
  const cards = myHand();
  const hand = $('tmHand');
  hand.dataset.skin = seatsByRel().me?.skin || 'classic';
  const deal = tm.phase === 'prep' && lastDeal !== gid;
  const sig = cards.map(c => `${c.id}:${c.kind}`).join(',');
  if (sig !== handSig || deal) {
    handSig = sig;
    if (deal) lastDeal = gid;
    hand.innerHTML = cards.map((c, i) => `<button type="button" class="card${deal ? ' deal' : ''}" data-id="${c.id}" aria-label="${kindOf(c.kind)}"${deal ? ` style="animation-delay:${i * 55}ms"` : ''}>${face(kindOf(c.kind))}<span class="kbd">${(i + 1) % 10}</span></button>`).join('');
    if (deal) cards.forEach((_, i) => sfx.deal(i));
  }
  const S = seatsByRel();
  const locked = !!S.me?.locked || lockPending === `${tm.gameId}:${tm.round}`;
  const lockedKind = S.me?.lockedKind ?? NONE;
  hand.classList.toggle('wait', tm.phase !== 'pick');
  hand.classList.toggle('picking', tm.phase === 'pick' && !locked);
  let marked = false;
  [...hand.children].forEach((b: any) => {
    const isSel = tm.phase === 'pick' && (localSel ? localSel === b.dataset.id : false);
    b.classList.toggle('sel', isSel);
    if (isSel) marked = true;
    b.classList.toggle('faded', tm.phase === 'pick' && locked && !isSel);
  });
  void marked; void lockedKind;
}

function tapCard(id: string) {
  const tm: any = first(h.conn().db.myTeamMatch.iter());
  const S = seatsByRel();
  if (!tm || tm.phase !== 'pick' || S.me?.locked || lockPending) return;
  if (localSel === id) { pressAction(); return; } // tap the chosen card again to lock it in
  localSel = id;
  sfx.select();
  h.call('teamSelect', { cardId: BigInt(id) });
  renderMatch(tm);
}
function pressAction() {
  const tm: any = first(h.conn().db.myTeamMatch.iter());
  if (!tm || tm.over) return;
  const S = seatsByRel();
  if (tm.phase === 'prep' && !S.me?.ready) { sfx.ready(); h.call('teamReady'); return; }
  if (tm.phase === 'pick' && !S.me?.locked && localSel && !lockPending) {
    lockPending = `${tm.gameId}:${tm.round}`;
    sfx.lock(); vibrate(25);
    h.call('teamLockIn').then(ok => { if (!ok) lockPending = ''; });
    renderMatch(tm);
  }
}
function renderAction(tm: any, S: any) {
  const b = $('tmAction');
  const locked = !!S.me?.locked || lockPending === `${tm.gameId}:${tm.round}`;
  let tx = '', on = false;
  if (tm.phase === 'prep') { tx = S.me?.ready ? 'Ready ✓' : 'Ready'; on = !S.me?.ready; }
  else if (tm.phase === 'pick') {
    const sel = localSel ? myHand().find(c => String(c.id) === localSel) : undefined;
    tx = locked ? 'Locked in' : sel ? `Lock in ${kindOf(sel.kind)}` : 'Pick a card';
    on = !locked && !!sel;
  } else tx = tm.phase === 'intro' ? 'Get ready' : tm.phase === 'banner' ? `Round ${tm.round}` : 'Next round soon';
  b.textContent = tx;
  b.disabled = !on;
  b.classList.toggle('go', on);
}
function renderHint(tm: any, S: any) {
  let t = '';
  if (tm.phase === 'prep') t = `You can see ${short(S.mate)}'s cards. Plan who covers which opponent.`;
  else if (tm.phase === 'pick') t = S.me?.locked ? `Locked in. Waiting for ${[S.mate, S.oppL, S.oppR].filter(s => s && !s.locked).map(short).join(', ') || 'the reveal'}…` : 'Your card plays against both opponents. Tap a card, then lock it in.';
  else if (tm.phase === 'result' || tm.phase === 'reveal') t = '';
  $('tmHint').textContent = t;
}

function frame() {
  const tm: any = first(h.conn().db.myTeamMatch.iter());
  if (!tm || tm.over || !h.showing('scrTeam')) return;
  const left = Math.max(0, localDeadline - Date.now());
  const s = Math.ceil(left / 1000);
  const el = $('tmTime');
  if (tm.phase === 'intro') {
    $('tiCount').textContent = String(Math.max(1, s));
    if (s !== lastCount && s > 0) { lastCount = s; sfx.count(); }
  }
  if (!el) return;
  if (tm.phase === 'pick' || tm.phase === 'prep') {
    el.textContent = String(s);
    el.classList.toggle('urgent', tm.phase === 'pick' && s <= 3);
    if (tm.phase === 'pick' && s <= 3 && s !== lastCount && s > 0) { lastCount = s; sfx.tickUrgent(); }
  } else el.textContent = 'VS';
}

function showIntro(S: any, tm: any) {
  const pl = (s: any) => s ? `<div class="tiPl">${avatarHtml(s.avatar, s.frame, 46)}<b>${short(s)}</b>${s.bot ? BOT_TAG : ''}</div>` : '';
  $('tiTitle').textContent = tm.mode === 'teambots' ? '2V2 VS BOTS' : 'TEAMS FOUND';
  $('tiUs').innerHTML = pl(S.me) + pl(S.mate);
  $('tiThem').innerHTML = pl(S.oppL) + pl(S.oppR);
  $('tmIntro').classList.remove('hide');
  sfx.match();
}
function showBanner(tm: any) {
  $('bn0').textContent = tm.round >= tm.totalRounds ? 'Final round' : `Round ${tm.round} of ${tm.totalRounds}`;
  $('bn1').textContent = tm.matchPoint ? 'MATCH POINT' : tm.double ? 'FINAL ROUND' : `ROUND ${tm.round}`;
  $('bn2').textContent = tm.double ? 'This round counts ×2' : 'Choose your card';
  const b = $('banner');
  b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
  sfx.banner();
}
function revealMoment(tm: any) {
  sfx.flip();
  setTimeout(() => {
    sfx.clash();
    if (tm.usLast > tm.themLast) sfx.roundWin(); else if (tm.usLast < tm.themLast) sfx.roundLose(); else sfx.roundDraw();
    if (tm.sweep) {
      vibrate([30, 40, 60]);
      const x = document.querySelector('#tmTable .xfire');
      if (x) burstAt(x, tm.sweep === 'us' ? ['#3ee6a0', '#ffc83d', '#fff'] : ['#ff5a7a', '#c62a8c', '#fff'], 40);
      void COLORS;
    }
  }, 350);
}

// ---------- end screen ----------
function showEnd(tm: any, _S: any) {
  if (tm.endResult === 'win') sfx.victory(); else if (tm.endResult === 'loss') sfx.defeat(); else sfx.roundDraw();
}
function renderEnd(tm: any, S: any) {
  $('tmEnd').classList.remove('hide');
  $('teTitle').textContent = tm.endResult === 'win' ? 'Victory!' : tm.endResult === 'loss' ? 'Defeat' : 'Draw';
  $('teTitle').className = 'te-' + tm.endResult;
  $('teUs').textContent = String(tm.usScore);
  $('teThem').textContent = String(tm.themScore);
  $('teUsNames').innerHTML = `You + ${short(S.mate)}`;
  $('teThemNames').innerHTML = `${short(S.oppL)} + ${short(S.oppR)}`;
  $('teChips').innerHTML = (tm.xpGain ? `<span class="ec">+${tm.xpGain} XP</span>` : '') + (tm.coinGain ? `<span class="ec"><i class="coin"></i>+${tm.coinGain}</span>` : '')
    + (tm.mode === 'teambots' ? '<span class="ec">half rewards vs bots</span>' : '');
  const people = (['me', 'mate', 'oppL', 'oppR'] as const).map(r => S[r]).filter(s => s && !s.bot);
  const here = people.filter(s => s.here);
  const want = here.filter(s => s.rematch);
  $('teSeats').innerHTML = (['me', 'mate', 'oppL', 'oppR'] as const).map(r => {
    const s = S[r];
    if (!s) return '';
    const st = s.bot && !s.left ? 'bot' : s.left ? 'left' : !s.here ? 'gone' : s.rematch ? 'rematch ✓' : '';
    return `<span class="teS ${r === 'me' || r === 'mate' ? 'us' : 'them'}">${avatarHtml(s.avatar, s.frame, 26)}<b>${short(s)}</b><small>${st}</small></span>`;
  }).join('');
  const solo = people.length <= 1;
  $('teRematch').textContent = tm.youRematch ? 'Waiting…' : solo ? 'Play again' : 'Rematch';
  $('teRematch').disabled = tm.youRematch;
  $('teNote').textContent = solo ? '' : tm.youRematch
    ? `${want.length} of ${here.length} want a rematch. Same teams; anyone who left becomes a bot.`
    : want.length ? `${want.map(short).join(', ')} want${want.length === 1 ? 's' : ''} a rematch` : 'Rematch keeps both teams together';
}

// ---------- team talk ----------
function renderTalkGrid() {
  $('ttGrid').innerHTML = SIGNALS.map(s => `<button class="ttSig" type="button" data-sig="${h.esc(s)}">${s.startsWith('Go ') ? mini(s.slice(3)) : ''}${h.esc(s)}</button>`).join('');
}
/** Your teammate's latest signal (or yours), if it's recent. */
let talkAt = new Map<string, number>();
function lastTalk(mine: boolean): string {
  const rows = Array.from(h.conn().db.myTeamTalk.iter() as Iterable<any>).filter(r => r.mine === mine).sort((a, b) => (a.id < b.id ? 1 : -1));
  const r = rows[0];
  if (!r) return '';
  const k = String(r.id);
  if (!talkAt.has(k)) talkAt.set(k, Date.now());
  return Date.now() - talkAt.get(k)! < 6000 ? r.body : '';
}
function renderTalkNotice() {
  const rows = Array.from(h.conn().db.myTeamTalk.iter() as Iterable<any>);
  let newest = talkSeen;
  for (const r of rows) {
    if (r.id > talkSeen && !r.mine) { sfx.msg(); vibrate(15); }
    if (r.id > newest) newest = r.id;
  }
  if (newest > talkSeen) {
    talkSeen = newest;
    setTimeout(() => { const tm: any = first(h.conn().db.myTeamMatch.iter()); if (tm && !tm.over) renderMatch(tm); }, 6100); // clear the bubble
  }
}
