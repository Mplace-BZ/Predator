#!/usr/bin/env node
// Hasło „MAX” (Chris, 2026-12-04): pełna analiza meczu na żywo w jednym wywołaniu.
// Użycie: node tools/max.mjs <fixtureId | fragment nazwy drużyny> [...]
// Sprawdza: wynik i minutę, czerwone kartki (bez anulowanych przez VAR), statystyki na żywo (strzały, celne, rożne, xG),
// tabelę (miejsca i punkty), stawkę (najbliższy mecz każdej drużyny), nieobecnych z nazwiska, wyjściowe składy (ilu podstawowych),
// profil goli drużyn (średnie, 1. połowa, po 75'), pogodę na stadionie i kursy na żywo.
const KEY = '3821c5caa752d0533003cfa14a4c2650';
const af = async p => { for (let k = 0; k < 3; k++) { try { return (await (await fetch('https://v3.football.api-sports.io' + p, { headers: { 'x-apisports-key': KEY } })).json()).response || []; } catch { await new Promise(r => setTimeout(r, 4000)); } } return []; };
const args = process.argv.slice(2);
let ids = args.filter(a => /^\d+$/.test(a)).map(Number);
const names = args.filter(a => !/^\d+$/.test(a));
if (names.length) {
  const live = await af('/fixtures?live=all'), today = await af(`/fixtures?date=${new Date().toISOString().slice(0, 10)}&timezone=Europe/Warsaw`);
  for (const n of names) { const re = new RegExp(n, 'i'); const f = [...live, ...today].find(x => re.test(x.teams.home.name + ' ' + x.teams.away.name)); if (f) ids.push(f.fixture.id); else console.log(`Nie znalazłem meczu: ${n}`); }
}
ids = [...new Set(ids)];
const sum = m => ['0-15', '16-30', '31-45'].reduce((a, k) => a + (m?.[k]?.total || 0), 0);
const late = m => (m?.['76-90']?.total || 0) + (m?.['91-105']?.total || 0);
for (const id of ids) {
  const [f] = await af(`/fixtures?id=${id}`); if (!f) continue;
  const H = f.teams.home, A = f.teams.away, el = f.fixture.status.elapsed;
  console.log(`\n=== ${f.league.country} · ${f.league.name} (${f.league.round}) · ${H.name} ${f.goals.home ?? '-'}:${f.goals.away ?? '-'} ${A.name} · ${f.fixture.status.short} ${el ?? ''}'`);
  // czerwone kartki (bez anulowanych)
  const ev = f.events || [];
  const reds = ev.filter(e => e.type === 'Card' && /Red/.test(e.detail) && !ev.some(v => v.type === 'Var' && /red card cancelled/i.test(v.detail || '') && v.player?.id === e.player?.id));
  console.log('CZERWONE: ' + (reds.length ? reds.map(e => `${e.time.elapsed}' ${e.team.name} (${e.player?.name})`).join(', ') : 'brak'));
  console.log('GOLE: ' + (ev.filter(e => e.type === 'Goal' && !/Missed/.test(e.detail)).map(e => `${e.time.elapsed}${e.time.extra ? '+' + e.time.extra : ''}' ${e.team.name}`).join(', ') || 'brak'));
  // statystyki na żywo
  for (const s of f.statistics || []) { const g = k => s.statistics.find(x => x.type === k)?.value ?? '-'; console.log(`STAT ${s.team.name}: strzały ${g('Total Shots')}, celne ${g('Shots on Goal')}, rożne ${g('Corner Kicks')}, posiadanie ${g('Ball Possession')}, xG ${g('expected_goals')}`); }
  if (!(f.statistics || []).length) console.log('STAT: brak statystyk na żywo w API');
  // tabela
  const st = (await af(`/standings?league=${f.league.id}&season=${f.league.season}`))[0]?.league?.standings?.flat() || [];
  for (const t of [H, A]) { const r = st.find(x => x.team.id === t.id); if (r) console.log(`TABELA ${t.name}: ${r.rank}. miejsce z ${st.length}, ${r.points} pkt, forma ${r.form || '-'}${r.description ? ' · ' + r.description : ''}`); }
  // stawka: najbliższy mecz
  for (const t of [H, A]) { const n = (await af(`/fixtures?team=${t.id}&next=2`)).find(x => x.fixture.id !== id); if (n) { const d = Math.round((new Date(n.fixture.date) - new Date(f.fixture.date)) / 864e5); console.log(`NASTĘPNY ${t.name}: za ${d} dni · ${n.league.name} (${n.league.round}) · ${n.teams.home.name} – ${n.teams.away.name}`); } }
  // nieobecni
  const inj = (await af(`/injuries?fixture=${id}`));
  for (const t of [H, A]) { const m = inj.filter(x => x.team.id === t.id).map(x => x.player.name + (x.player.type === 'Questionable' ? '?' : '')); console.log(`NIEOBECNI ${t.name}: ${m.length ? m.join(', ') : 'brak zgłoszonych'}`); }
  // składy: ilu podstawowych
  const lu = await af(`/fixtures/lineups?fixture=${id}`);
  for (const t of lu.filter(t => t.startXI?.length)) {
    const last = (await af(`/fixtures?team=${t.team.id}&last=8`)).filter(x => x.fixture.id !== id), cnt = {};
    for (const x of last) { const l = (await af(`/fixtures/lineups?fixture=${x.fixture.id}`)).find(y => y.team.id === t.team.id); if (l?.startXI) for (const p of l.startXI) cnt[p.player.id] = (cnt[p.player.id] || 0) + 1; }
    const regs = Object.entries(cnt).sort((a, b) => b[1] - a[1]).slice(0, 11).map(([p]) => +p);
    const n = t.startXI.filter(p => regs.includes(p.player.id)).length;
    console.log(`SKŁAD ${t.team.name}: ${n} z 11 podstawowych · ławka: ${t.substitutes.slice(0, 6).map(p => p.player.name).join(', ')}`);
  }
  if (!lu.length) console.log('SKŁADY: brak w API');
  // profil goli
  for (const t of [H, A]) { const s = await af(`/teams/statistics?league=${f.league.id}&season=${f.league.season}&team=${t.id}`); if (!s?.fixtures) continue; const gf = s.goals.for, ga = s.goals.against; console.log(`PROFIL ${t.name} (${s.fixtures.played.total} m.): strzela ${gf.average.total}, traci ${ga.average.total} · 1. poł. strzela ${sum(gf.minute)}/${gf.total.total} · po 75' strzela ${late(gf.minute)}, traci ${late(ga.minute)} · bez gola ${s.failed_to_score.total} · czyste konto ${s.clean_sheet.total}`); }
  // pogoda
  const city = f.fixture.venue?.city;
  if (city) { try { const g = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city.split(',')[0])}&count=10`)).json()).results?.find(r => r.country === f.league.country || r.country_code === ({ Netherlands: 'NL', Portugal: 'PT', Spain: 'ES', England: 'GB', Italy: 'IT', Germany: 'DE', France: 'FR', Poland: 'PL' })[f.league.country]); if (g) { const w = (await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,precipitation,wind_speed_10m`)).json()).current; console.log(`POGODA ${city}: ${w.temperature_2m}°C, opad ${w.precipitation} mm, wiatr ${w.wind_speed_10m} km/h`); } } catch { console.log('POGODA: brak'); } }
  // kursy na żywo
  const [o] = await af(`/odds/live?fixture=${id}`);
  if (o) { for (const b of o.odds) if ([59, 25, 27, 70, 49].includes(b.id)) console.log(`KURS ${b.name}: ${b.values.slice(0, 8).map(v => v.value + (v.handicap ? '(' + v.handicap + ')' : '') + '=' + v.odd + (v.suspended ? '!' : '')).join(' ')}`); }
  else console.log('KURSY: brak na żywo w API');
}
