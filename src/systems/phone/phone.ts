import { create } from 'zustand';
import { useGame } from '@/stores/gameStore';

export interface PhoneMessage { id: string; from: string; text: string; day: number; minutes: number; read: boolean; kind: 'job' | 'bank' | 'event' | 'npc' | 'system' }
export interface PhoneSettings { theme: 'dark' | 'light'; notify: boolean; sound: boolean }
export interface MissionLogEntry { title: string; jobId: string; reward: number; day: number }

interface PhoneStore {
  messages: PhoneMessage[];
  settings: PhoneSettings;
  log: MissionLogEntry[];
}

export const usePhone = create<PhoneStore>(() => ({ messages: [], settings: { theme: 'dark', notify: true, sound: true }, log: [] }));

let ctx: AudioContext | null = null;
function ping() {
  try {
    ctx ??= new AudioContext();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(880, ctx.currentTime);
    o.frequency.setValueAtTime(1320, ctx.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.26);
  } catch {
    /* audio unavailable */
  }
}

/** a message on Joshqin's phone (also a HUD toast when notifications are on) */
export function pushMessage(from: string, text: string, kind: PhoneMessage['kind'] = 'system', toast = true) {
  const g = useGame.getState();
  const st = usePhone.getState();
  const m: PhoneMessage = { id: Math.random().toString(36).slice(2), from, text, day: g.day, minutes: g.minutes, read: false, kind };
  usePhone.setState({ messages: [m, ...st.messages].slice(0, 60) });
  if (st.settings.notify && toast) g.notify(`✉ ${from}: ${text}`, 'info');
  if (st.settings.sound) ping();
}

export function markAllRead() {
  usePhone.setState({ messages: usePhone.getState().messages.map((m) => (m.read ? m : { ...m, read: true })) });
}

export function setPhoneSettings(p: Partial<PhoneSettings>) {
  usePhone.setState({ settings: { ...usePhone.getState().settings, ...p } });
}

export function logMission(e: MissionLogEntry) {
  usePhone.setState({ log: [e, ...usePhone.getState().log].slice(0, 40) });
}

export function phoneSave() {
  const s = usePhone.getState();
  return { messages: s.messages.slice(0, 40), settings: s.settings };
}

export function loadPhone(data: unknown, log: MissionLogEntry[] | undefined) {
  const d = (data ?? {}) as Partial<PhoneStore>;
  const settings = { theme: 'dark', notify: true, sound: true, ...(d.settings ?? {}) } as PhoneSettings;
  const messages = Array.isArray(d.messages) ? d.messages.filter((m) => m && typeof m.text === 'string').slice(0, 60) : [];
  usePhone.setState({ settings, messages, log: Array.isArray(log) ? log : [] });
}
