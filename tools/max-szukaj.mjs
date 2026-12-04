#!/usr/bin/env node
// „MAX, szukaj meczów z golem do przerwy”: skan trwających (do 35') i zaczynających się w ciągu 60 min meczów.
// Bramka (lekcja 2026-12-04, Alcorcón 55% bez statystyk): typ tylko przy szansie ≥ 65%; każdy wybrany mecz
// dostaje od razu pełną analizę tools/max.mjs. Gdy nic nie spełnia progu — piszemy wprost „nic dobrego teraz nie leci”.
// Użycie: node tools/max-szukaj.mjs [ile=2] [prog=0.65]
import { execFileSync } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
const KEY = '3821c5caa752d0533003cfa14a4c2650';
const af = async p => { for (let k = 0; k < 3; k++) { try { return (await (await fetch('https://v3.football.api-sports.io' + p, { headers: { 'x-apisports-key': KEY } })).json()).response || []; } catch { await new Promise(r => setTimeout(r, 4000)); } } return []; };
const POS = process.argv.slice(2).filter(a => !a.startsWith('--'));
const ILE = +(POS[0] || 2), PROG = +(POS[1] || 0.65);
// --top: tylko popularne ligi (1. i 2. poziom), które zwykle są w STS
const TOP = new Set([39, 40, 41, 140, 141, 135, 136, 78, 79, 61, 62, 88, 89, 94, 95, 144, 203, 204, 179, 180, 106, 107, 197, 218, 207, 119, 345, 71, 72, 128, 129, 262, 253, 307, 2, 3, 848, 45, 48, 143, 81, 137, 66, 96]);
const ONLYTOP = process.argv.includes('--top');
const h1 = m => ['0-15', '16-30', '31-45'].reduce((a, k) => a + (m?.[k]?.total || 0), 0);
const now = Date.now(), day = new Date().toISOString().slice(0, 10);
const live = await af('/fixtures?live=all'), today = await af(`/fixtures?date=${day}&timezone=Europe/Warsaw`);
const cand = [...live.filter(f => f.fixture.status.short === '1H' && (f.fixture.status.elapsed || 0) <= 35),
  ...today.filter(f => f.fixture.status.short === 'NS' && new Date(f.fixture.date) - now < (ONLYTOP ? 120 : 60) * 60e3 && new Date(f.fixture.date) > now - 5 * 60e3)]
  .filter(f => !['Russia', 'Belarus', 'Iran'].includes(f.league.country) && (!ONLYTOP || TOP.has(f.league.id)));
const out = [];
for (const f of cand) {
  const st = [];
  for (const t of [f.teams.home, f.teams.away]) { const s = await af(`/teams/statistics?league=${f.league.id}&season=${f.league.season}&team=${t.id}`); st.push(s?.fixtures?.played?.total >= 6 ? { p: s.fixtures.played.total, f: h1(s.goals.for.minute), a: h1(s.goals.against.minute) } : null); }
  if (!st[0] || !st[1]) continue;
  const lam = (st[0].f / st[0].p + st[1].a / st[1].p) / 2 + (st[1].f / st[1].p + st[0].a / st[0].p) / 2;
  const el = f.fixture.status.elapsed || 0, g = (f.goals.home || 0) + (f.goals.away || 0);
  const p = 1 - Math.exp(-lam * Math.max(1, 47 - el) / 45);
  out.push({ f, p, el, g, live: !!(f.statistics || []).length });
}
out.sort((a, b) => b.p - a.p);
console.log('KANDYDACI: ' + out.slice(0, 8).map(x => `${x.f.teams.home.name} – ${x.f.teams.away.name} (${x.f.league.name}, ${x.f.fixture.status.short === 'NS' ? x.f.fixture.date.slice(11, 16) : x.el + "'"}) ${Math.round(x.p * 100)}%`).join(' · '));
const ok = out.filter(x => x.p >= PROG).slice(0, ILE);
if (!ok.length) { console.log(`NIC DOBREGO TERAZ NIE LECI (żaden mecz nie ma ≥ ${Math.round(PROG * 100)}% na gola do przerwy). Najlepszy: ${out[0] ? `${out[0].f.teams.home.name} – ${out[0].f.teams.away.name} ${Math.round(out[0].p * 100)}%` : 'brak'}`); process.exit(0); }
for (const x of ok) {
  console.log(`\n>>> ${Math.round(x.p * 100)}% gol do przerwy · ${x.f.teams.home.name} ${x.f.goals.home ?? ''}:${x.f.goals.away ?? ''} ${x.f.teams.away.name} · ${x.f.fixture.status.short === 'NS' ? 'start ' + x.f.fixture.date.slice(11, 16) : x.el + "'"} · statystyki na żywo: ${x.live ? 'TAK' : 'NIE (typ tylko z profilu drużyn)'}`);
  try { console.log(execFileSync('node', [path.join(path.dirname(fileURLToPath(import.meta.url)), 'max.mjs'), String(x.f.fixture.id)], { encoding: 'utf8', timeout: 120000 })); } catch (e) { console.log('MAX: błąd ' + e.message.slice(0, 100)); }
}
