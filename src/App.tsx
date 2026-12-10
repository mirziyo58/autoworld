import { useEffect, useRef, useState } from 'react';
import { Game, gameRef } from '@/game/Game';
import { detectDevice, hasWebGL2 } from '@/game/engine/device';
import { useGame } from '@/stores/gameStore';
import MainMenu from '@/ui/menus/MainMenu';
import HUD from '@/ui/hud/HUD';
import TouchControls from '@/ui/touch/TouchControls';
import Shell from '@/ui/panels/Shell';
import { Logo } from '@/ui/Logo';

function requestLandscapeMode() {
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  try {
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
    else el.webkitRequestFullscreen?.();
  } catch {
    /* ignore */
  }
  try {
    const ori = screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> };
    void ori?.lock?.('landscape')?.catch(() => undefined);
  } catch {
    /* orientation lock unsupported (e.g., iOS Safari) */
  }
}

export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [step, setStep] = useState<string | null>('Tayyorlanmoqda…');
  const [error, setError] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [isPortrait, setIsPortrait] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
  );
  const [portraitBypass, setPortraitBypass] = useState(false);
  const screenState = useGame((s) => s.screen);
  const panel = useGame((s) => s.panel);
  const touch = useGame((s) => s.device.touch);
  const mobile = useGame((s) => s.device.mobile);
  const btnScale = useGame((s) => s.settings.touchButtonScale);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    const check = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 760;
      setIsPortrait(portrait);
      if (!portrait) setPortraitBypass(false);

      const nextDevice = detectDevice();
      const prev = useGame.getState().device;
      if (nextDevice.touch !== prev.touch || nextDevice.mobile !== prev.mobile) {
        useGame.setState({ device: nextDevice });
        if (nextDevice.touch) gameRef.current?.input.exitPointerLock();
        else gameRef.current?.input.releaseAll();
      }
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  useEffect(() => {
    if (!hasWebGL2()) {
      setError('Brauzeringiz WebGL 2 ni qo‘llab-quvvatlamaydi. Chrome, Edge, Safari 15+ yoki Firefoxning yangi versiyasini oching.');
      return;
    }
    const g = new Game(canvas.current!);
    gameRef.current = g;
    let alive = true;
    g.init((s) => alive && setStep(s))
      .then(() => alive && setStep(null))
      .catch((e: unknown) => {
        console.error(e);
        setError('O‘yinni ishga tushirib bo‘lmadi: ' + String(e));
      });
    return () => {
      alive = false;
      g.dispose();
      gameRef.current = null;
    };
  }, []);

  const showRotateOverlay = (mobile || touch) && isPortrait && !portraitBypass && !step && !error;

  return (
    <div className={`game-root ${touch ? 'is-touch' : ''}`} style={{ ['--btn' as string]: btnScale }}>
      {gmpQuotaExceeded && (
        <div className="gmap-quota-banner" role="alert">
          <span>
            Google Maps demo kaliti limiti tugadi. Xaritadan to‘liq foydalanish uchun API kalit limitini tekshiring:{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noreferrer"
            >
              Google Maps AI Studio qo‘llanmasi
            </a>
          </span>
          <button type="button" onClick={() => setGmpQuotaExceeded(false)} aria-label="Yopish">✕</button>
        </div>
      )}
      <canvas ref={canvas} className="game-canvas" tabIndex={0} />
      {!step && !error && screenState === 'menu' && !panel && <MainMenu />}
      {!step && !error && screenState === 'playing' && <HUD />}
      {!step && !error && screenState === 'playing' && touch && !panel && <TouchControls />}
      {!step && !error && panel && <Shell />}
      {showRotateOverlay && (
        <div className="rotate-overlay" role="dialog" aria-modal="true">
          <div className="rotate-card">
            <svg className="rotate-phone-svg" viewBox="0 0 80 80" aria-hidden="true">
              <rect x="24" y="10" width="32" height="58" rx="6" fill="none" stroke="#e9b44c" strokeWidth="3" />
              <circle cx="40" cy="60" r="2.5" fill="#e9b44c" />
              <path d="M12 36 A 28 28 0 0 1 28 10" fill="none" stroke="#2bb3c0" strokeWidth="2.5" strokeLinecap="round" />
              <polygon points="10,41 16,33 8,32" fill="#2bb3c0" />
            </svg>
            <h2>Telefonni gorizontal holatga buring</h2>
            <p>AutoWorld o‘yini qulay boshqaruv, rul va to‘liq ekran uchun yonbosh (gorizontal) holatda o‘ynaladi.</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn primary" onClick={requestLandscapeMode}>
                Gorizontal rejimga o‘tish
              </button>
              <button type="button" className="btn" onClick={() => setPortraitBypass(true)}>
                Shunday davom etish
              </button>
            </div>
          </div>
        </div>
      )}
      {(step || error) && (
        <div className="loading">
          <div className="loading-inner">
            <Logo />
            {error ? (
              <p style={{ maxWidth: 420, marginTop: 24, color: '#ff9a92' }}>{error}</p>
            ) : (
              <>
                <div className="bar"><i /></div>
                <p>{step}</p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
