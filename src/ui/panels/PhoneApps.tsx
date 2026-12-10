import { useEffect, useState } from 'react';
import { useGame } from '@/stores/gameStore';
import { usePhone, markAllRead, setPhoneSettings } from '@/systems/phone/phone';
import { cancelMission, JOBS } from '@/systems/jobs/missions';
import { NAV } from '@/game/nav/Navigator';
import { POIS } from '@/game/world/cityLayout';
import { PROPERTY_MAP } from '@/config/properties';
import { formatSom } from '@/utils/math';
import { JobsPanel, PropertiesPanel } from './panels';
import { SEASON_DEV, SEASON_NAMES, SEASONS, WEATHER_NAMES, seasonOf } from '@/systems/world/seasons';
import { setPhoneKey, PHONE_KEYS } from '@/game/input/InputManager';
import type { WeatherKind } from '@/types';
import { gameRef } from '@/game/Game';

const fmtT = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;

function gpsTo(x: number, z: number, label: string) {
  NAV.setTarget({ x, z });
  useGame.setState({ waypoint: { x, z }, panel: null });
  useGame.getState().notify(`GPS: ${label}`, 'info');
}

/** Xabarlar — NPC messages, job and bank notices, event invitations */
export function MessagesApp() {
  const msgs = usePhone((s) => s.messages);
  useEffect(() => {
    const t = setTimeout(markAllRead, 600);
    return () => clearTimeout(t);
  }, [msgs.length]);
  return (
    <>
      <h2 className="ptitle">Xabarlar</h2>
      {msgs.length === 0 && <p className="psub">Hozircha xabar yo‘q.</p>}
      <div className="msgs">
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.read ? '' : 'new'} k-${m.kind}`}>
            <div className="row"><b>{m.from}</b><span className="spacer" /><span className="k">{m.day}-kun {fmtT(m.minutes)}</span></div>
            <span>{m.text}</span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Ishlar — active objective, job list and finished-job history */
export function JobsApp() {
  const mission = useGame((s) => s.mission);
  const log = usePhone((s) => s.log);
  const step = mission ? mission.steps[mission.stepIndex] : null;
  return (
    <>
      {mission && step && (
        <div className="card sel" style={{ marginBottom: 12 }}>
          <span className="k">Joriy ish · {mission.stepIndex + 1}/{mission.steps.length}-bosqich</span>
          <b>{mission.title}</b>
          <span>{step.label}</span>
          <span className="k">Haq: {formatSom(mission.reward)}</span>
          <div className="row">
            <button className="btn primary" onClick={() => gpsTo(step.pos.x, step.pos.z, step.label)}>GPS yo‘nalish</button>
            <button className="btn danger" onClick={() => cancelMission()}>Bekor qilish</button>
          </div>
        </div>
      )}
      <JobsPanel />
      {log.length > 0 && (
        <>
          <h3 style={{ margin: '18px 0 6px' }}>Bajarilgan ishlar</h3>
          {log.slice(0, 12).map((e, i) => (
            <div key={i} className="tx"><span>{e.title}<span className="k"> · {e.day}-kun · {JOBS.find((j) => j.id === e.jobId)?.name ?? 'Tadbir'}</span></span><span className="plus">+{formatSom(e.reward)}</span></div>
          ))}
        </>
      )}
    </>
  );
}

/** Uylar — property market plus "set as GPS destination" for home and owned houses */
export function HousesApp() {
  const owned = useGame((s) => s.properties);
  const home = POIS.find((p) => p.kind === 'home');
  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <b>Mening uylarim</b>
        {home && <div className="row"><span>{home.name}</span><span className="spacer" /><button className="btn" onClick={() => gpsTo(home.pos.x, home.pos.z, home.name)}>Uyga yo‘l</button></div>}
        {owned.map((id) => {
          const poi = POIS.find((p) => p.propertyId === id);
          const pr = PROPERTY_MAP[id];
          return poi && pr ? <div key={id} className="row"><span>{pr.name}</span><span className="spacer" /><button className="btn" onClick={() => gpsTo(poi.pos.x, poi.pos.z, pr.name)}>GPS</button></div> : null;
        })}
      </div>
      <PropertiesPanel />
    </>
  );
}

/** phone preferences (theme, notifications, sound, shortcut) — game settings stay in the pause menu */
export function PhoneSettingsApp() {
  const st = usePhone((s) => s.settings);
  const [key, setKey] = useState(() => { try { return localStorage.getItem('uzbek-life:phoneKey') ?? 'Tab'; } catch { return 'Tab'; } });
  return (
    <>
      <h2 className="ptitle">Telefon sozlamalari</h2>
      <div className="card">
        <div className="row"><b>Mavzu</b><span className="spacer" /><div className="seg">{(['dark', 'light'] as const).map((t) => <button key={t} className={st.theme === t ? 'on' : ''} onClick={() => setPhoneSettings({ theme: t })}>{t === 'dark' ? 'Tungi' : 'Kunduzgi'}</button>)}</div></div>
        <div className="row"><b>Xabarlar ekranda chiqsin</b><span className="spacer" /><button className={`btn ${st.notify ? 'primary' : ''}`} onClick={() => setPhoneSettings({ notify: !st.notify })}>{st.notify ? 'Yoqilgan' : 'O‘chirilgan'}</button></div>
        <div className="row"><b>Xabar ovozi</b><span className="spacer" /><button className={`btn ${st.sound ? 'primary' : ''}`} onClick={() => setPhoneSettings({ sound: !st.sound })}>{st.sound ? 'Yoqilgan' : 'O‘chirilgan'}</button></div>
        <div className="row"><b>Telefon tugmasi</b><span className="spacer" /><div className="seg">{PHONE_KEYS.map((k) => <button key={k.code} className={key === k.code ? 'on' : ''} onClick={() => { setPhoneKey(k.code); setKey(k.code); }}>{k.label}</button>)}</div></div>
      </div>
      <button className="btn" style={{ marginTop: 14 }} onClick={() => useGame.getState().setPanel('credits')}>Ilova haqida · mualliflar va litsenziyalar</button>
    </>
  );
}

/** developer-only: switch season / weather and start cultural events (dev server or URL ?dev) */
export function DevToolsPanel() {
  const day = useGame((s) => s.day);
  const weather = useGame((s) => s.weather);
  const [, force] = useState(0);
  const g = gameRef.current;
  const season = seasonOf(day);
  return (
    <>
      <h2 className="ptitle">Dev: ob-havo, fasl, tadbirlar</h2>
      <p className="psub">Faqat ishlab chiquvchi rejimi. Fasl almashtirish saqlanmaydi.</p>
      <div className="card">
        <b>Fasl: {SEASON_NAMES[season]}{SEASON_DEV.override ? ' (qo‘lda)' : ''}</b>
        <div className="seg">
          <button className={!SEASON_DEV.override ? 'on' : ''} onClick={() => { SEASON_DEV.override = null; force((n) => n + 1); }}>Avto</button>
          {SEASONS.map((s) => <button key={s} className={SEASON_DEV.override === s ? 'on' : ''} onClick={() => { SEASON_DEV.override = s; force((n) => n + 1); }}>{SEASON_NAMES[s]}</button>)}
        </div>
        <b>Ob-havo</b>
        <div className="seg">{(Object.keys(WEATHER_NAMES) as WeatherKind[]).map((w) => <button key={w} className={weather === w ? 'on' : ''} onClick={() => useGame.setState({ weather: w })}>{WEATHER_NAMES[w]}</button>)}</div>
      </div>
      <div className="card">
        <b>Madaniy tadbirlar</b>
        {g?.cultural?.list().map((e) => (
          <div key={e.id} className="row"><span>{e.name}{e.active ? ' · faol' : ''}</span><span className="spacer" /><button className="btn" onClick={() => { g.cultural!.start(e.id); force((n) => n + 1); }}>Boshlash</button></div>
        ))}
        <button className="btn danger" onClick={() => { g?.cultural?.stop(); force((n) => n + 1); }}>Tadbirni tugatish</button>
      </div>
    </>
  );
}

