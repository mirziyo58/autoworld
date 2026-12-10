import { useEffect, useRef, useState } from 'react';
import { gameRef } from '@/game/Game';
import type { ButtonId } from '@/game/input/InputManager';
import { useGame } from '@/stores/gameStore';

function SteeringWheelIcon({ angle }: { angle: number }) {
  return (
    <svg
      className="steer-svg"
      viewBox="0 0 120 120"
      style={{ transform: `rotate(${angle}deg)` }}
      aria-hidden="true"
    >
      <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(237,230,216,0.58)" strokeWidth="10" />
      <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(14,27,44,0.45)" strokeWidth="2.5" />
      {/* 12 o'clock center strip */}
      <rect x="57" y="5" width="6" height="10" rx="2" fill="#e9b44c" />
      {/* 3 spokes */}
      <path d="M13 56 L45 58 L45 64 L13 66 Z" fill="rgba(237,230,216,0.48)" />
      <path d="M107 56 L75 58 L75 64 L107 66 Z" fill="rgba(237,230,216,0.48)" />
      <path d="M55 72 L65 72 L64 107 L56 107 Z" fill="rgba(237,230,216,0.48)" />
      {/* Center hub */}
      <circle cx="60" cy="60" r="16" fill="rgba(14,27,44,0.68)" stroke="rgba(43,179,192,0.75)" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="5" fill="#2bb3c0" />
    </svg>
  );
}

/** Mobile landscape touch controls: transparent joystick on foot, rotatable steering wheel + forward/reverse pedals in vehicle */
export default function TouchControls() {
  const inVehicle = useGame((s) => s.hud.inVehicle);
  const vkind = useGame((s) => s.hud.vehicleKind);
  const engineOn = useGame((s) => s.hud.engineOn);
  const inter = useGame((s) => s.hud.interaction);
  const vact = useGame((s) => s.hud.vehicleAction);
  const setPanel = useGame((s) => s.setPanel);
  const btnScale = useGame((s) => s.settings.touchButtonScale);

  const [joy, setJoy] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const [steerVal, setSteerVal] = useState(0);
  const [wheelActive, setWheelActive] = useState(false);
  const [sprint, setSprint] = useState(false);
  const [walkSlow, setWalkSlow] = useState(false);
  const [activeBtn, setActiveBtn] = useState<Record<string, boolean>>({});

  const joyId = useRef<number | null>(null);
  const steerId = useRef<number | null>(null);
  const wheelPadRef = useRef<HTMLDivElement>(null);
  const lookPtrs = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDist = useRef<number | null>(null);

  const input = () => gameRef.current?.input;

  useEffect(() => {
    if (!inVehicle) {
      steerId.current = null;
      setSteerVal(0);
      setWheelActive(false);
      input()?.setSteer(null);
    } else {
      joyId.current = null;
      setJoy(null);
      input()?.setJoystick(0, 0);
      setSprint(false);
      input()?.setButton('sprint', false);
    }
  }, [inVehicle]);

  useEffect(() => () => {
    input()?.releaseAll();
  }, []);

  // ---------- On-foot transparent scroll joystick ----------
  const joyDown = (e: React.PointerEvent) => {
    if (joyId.current !== null) return;
    e.preventDefault();
    joyId.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setJoy({ x: e.clientX, y: e.clientY, kx: e.clientX, ky: e.clientY });
  };
  const joyMove = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current || !joy) return;
    const R = 54 * btnScale;
    let dx = e.clientX - joy.x;
    let dy = e.clientY - joy.y;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setJoy({ ...joy, kx: joy.x + dx, ky: joy.y + dy });
    input()?.setJoystick(dx / R, -dy / R);
  };
  const joyUp = (e: React.PointerEvent) => {
    if (e.pointerId !== joyId.current) return;
    joyId.current = null;
    setJoy(null);
    input()?.setJoystick(0, 0);
  };

  // ---------- In-vehicle rotatable steering wheel ("ro'l") ----------
  const applyWheelPointer = (clientX: number) => {
    const pad = wheelPadRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const rad = Math.max(36, rect.width * 0.44);
    const raw = Math.max(-1, Math.min(1, (clientX - cx) / rad));
    const mag = Math.abs(raw);
    const val = mag < 0.06 ? 0 : Math.sign(raw) * Math.pow((mag - 0.06) / 0.94, 1.15);
    setSteerVal(val);
    input()?.setSteer(val);
  };
  const wheelDown = (e: React.PointerEvent) => {
    if (steerId.current !== null) return;
    e.preventDefault();
    steerId.current = e.pointerId;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setWheelActive(true);
    applyWheelPointer(e.clientX);
  };
  const wheelMove = (e: React.PointerEvent) => {
    if (e.pointerId !== steerId.current) return;
    applyWheelPointer(e.clientX);
  };
  const wheelUp = (e: React.PointerEvent) => {
    if (e.pointerId !== steerId.current) return;
    steerId.current = null;
    setWheelActive(false);
    setSteerVal(0);
    input()?.setSteer(0);
  };

  // ---------- Camera drag look + 2-finger pinch zoom ----------
  const lookDown = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    lookPtrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (lookPtrs.current.size === 2) {
      const [a, b] = Array.from(lookPtrs.current.values());
      pinchDist.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const lookMove = (e: React.PointerEvent) => {
    const prev = lookPtrs.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    lookPtrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (lookPtrs.current.size === 2) {
      const [a, b] = Array.from(lookPtrs.current.values());
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist.current !== null) {
        const delta = pinchDist.current - dist;
        if (Math.abs(delta) > 2) input()?.addZoom(delta * 0.045);
      }
      pinchDist.current = dist;
    } else if (lookPtrs.current.size === 1) {
      input()?.addLook(dx * 1.55, dy * 1.55);
    }
  };
  const lookUp = (e: React.PointerEvent) => {
    lookPtrs.current.delete(e.pointerId);
    if (lookPtrs.current.size < 2) pinchDist.current = null;
  };

  const hold = (id: ButtonId) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setActiveBtn((s) => ({ ...s, [id]: true }));
      input()?.setButton(id, true);
    },
    onPointerUp: () => {
      setActiveBtn((s) => ({ ...s, [id]: false }));
      input()?.setButton(id, false);
    },
    onPointerCancel: () => {
      setActiveBtn((s) => ({ ...s, [id]: false }));
      input()?.setButton(id, false);
    },
  });

  const tap = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      fn();
    },
  });

  return (
    <div className="touch" onContextMenu={(e) => e.preventDefault()}>
      <div
        className="look"
        onPointerDown={lookDown}
        onPointerMove={lookMove}
        onPointerUp={lookUp}
        onPointerCancel={lookUp}
      />

      {/* Left thumb zone: transparent scroll joystick on foot OR rotatable steering wheel in vehicle */}
      {inVehicle ? (
        <div
          className="steerzone"
          onPointerDown={wheelDown}
          onPointerMove={wheelMove}
          onPointerUp={wheelUp}
          onPointerCancel={wheelUp}
        >
          <div ref={wheelPadRef} className={`steer-wheel ${wheelActive ? 'on' : ''}`}>
            <SteeringWheelIcon angle={steerVal * 125} />
            <span className="steer-lbl">{vkind === 'bicycle' || vkind === 'scooter' ? 'RUL' : 'RO‘L'}</span>
          </div>
        </div>
      ) : (
        <div
          className="joyzone"
          onPointerDown={joyDown}
          onPointerMove={joyMove}
          onPointerUp={joyUp}
          onPointerCancel={joyUp}
        >
          {!joy && (
            <div className="joy-rest" aria-hidden="true">
              <div className="joy-ticks">
                <span>▲</span><span>▼</span><span>◀</span><span>▶</span>
              </div>
              <div className="joy-knob-rest" />
            </div>
          )}
          {joy && (
            <>
              <div className="joy-base" style={{ left: joy.x, top: joy.y }} />
              <div className="joy-knob" style={{ left: joy.kx, top: joy.ky }} />
            </>
          )}
        </div>
      )}

      {/* Top right quick action strip */}
      <div className="ttop">
        <button type="button" {...tap(() => setPanel('map'))} aria-label="Xarita" title="Xarita">M</button>
        <button type="button" {...tap(() => setPanel('phone'))} aria-label="Telefon" title="Telefon">☎</button>
        <button type="button" {...tap(() => setPanel('pause'))} aria-label="Pauza" title="Pauza">II</button>
        {inVehicle && (
          <>
            <button type="button" {...tap(() => input()?.press('horn'))} aria-label="Signal">♪</button>
            <button type="button" {...tap(() => input()?.press('lights'))} aria-label="Faralar">◉</button>
            <button type="button" {...tap(() => input()?.press('signalLeft'))} aria-label="Chapga burilish">◀</button>
            <button type="button" {...tap(() => input()?.press('signalRight'))} aria-label="O‘ngga burilish">▶</button>
            {vkind !== 'bicycle' && (
              <button
                type="button"
                className={engineOn ? 'on' : ''}
                {...tap(() => input()?.press('engine'))}
                aria-label="Dvigatel"
              >
                ⏻
              </button>
            )}
          </>
        )}
      </div>

      {/* Right thumb controls */}
      {inVehicle ? (
        <div className="tbtns-drive">
          <div className="drive-aux">
            <button type="button" className="tbtn sm" {...tap(() => gameRef.current?.toggleCamera())}>Kamera</button>
            {vact && (
              <button type="button" className="tbtn sm act" {...tap(() => gameRef.current?.pressVehicleAction())}>
                {vact.split(' ')[0]}
              </button>
            )}
            <button type="button" className="tbtn sm" {...tap(() => gameRef.current?.pressInteract())}>Tushish</button>
            <button type="button" className={`tbtn sm ${activeBtn.handbrake ? 'on' : ''}`} {...hold('handbrake')}>
              Tormoz P
            </button>
          </div>
          <div className="pedals">
            <button
              type="button"
              className={`pedal brake ${activeBtn.brake ? 'on' : ''}`}
              {...hold('brake')}
              aria-label="Orqaga va tormoz"
            >
              <span className="p-arrow">▼</span>
              <span className="p-tread" />
              <span className="p-lbl">Orqaga</span>
            </button>
            <button
              type="button"
              className={`pedal gas ${activeBtn.accelerate ? 'on' : ''}`}
              {...hold('accelerate')}
              aria-label="Oldinga va gaz"
            >
              <span className="p-arrow">▲</span>
              <span className="p-tread" />
              <span className="p-lbl">Oldinga</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="tbtns tbtns-foot">
          <div className="foot-aux">
            {inter && (
              <button type="button" className="tbtn act" {...tap(() => gameRef.current?.pressInteract())}>
                {inter.length > 13 ? inter.slice(0, 12) + '…' : inter}
              </button>
            )}
            <button
              type="button"
              className={`tbtn sm ${walkSlow ? 'on' : ''}`}
              {...tap(() => {
                setWalkSlow((w) => !w);
                input()?.press('walk');
              })}
            >
              Sekin
            </button>
            <button
              type="button"
              className={`tbtn ${sprint ? 'on' : ''}`}
              {...tap(() => {
                const next = !sprint;
                setSprint(next);
                if (next && walkSlow) {
                  setWalkSlow(false);
                  input()?.press('walk');
                }
                input()?.setButton('sprint', next);
              })}
            >
              Tez
            </button>
          </div>
          <button type="button" className="tbtn big jump" {...tap(() => input()?.press('jump'))}>
            Sakrash
          </button>
        </div>
      )}
    </div>
  );
}
