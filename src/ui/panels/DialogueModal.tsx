import { chooseDialogue, closeDialogue } from '@/systems/npc/dialogue';
import { useGame } from '@/stores/gameStore';

export function DialogueModal() {
  const d = useGame((s) => s.dialogue);
  if (!d) return null;

  const isJasur = d.mode === 'jasur';

  return (
    <div className="shell-bg" onPointerDown={(e) => !isJasur && e.target === e.currentTarget && closeDialogue()}>
      <div className="shell" style={{ maxWidth: 640, width: '94vw', gridTemplateColumns: '1fr', height: 'auto', maxHeight: '86vh' }}>
        <div className="content" style={{ padding: 22 }}>
          {!isJasur && <button className="close-x" onClick={closeDialogue} aria-label="Yopish">✕</button>}
          <div className="row" style={{ alignItems: 'center', marginBottom: 6 }}>
            <h2 className="ptitle" style={{ margin: 0 }}>{d.npcName}</h2>
            <span className="badge ok">{d.roleLabel}</span>
            <span className="badge">{d.placeLabel}</span>
          </div>
          <p className="psub" style={{ marginBottom: 12 }}>
            {isJasur ? 'Ish bo‘yicha topshiriq — qaror qabul qiling' : 'Suhbat — savol yoki javob tanlang'}
          </p>

          <div
            className="list"
            style={{
              gap: 8,
              maxHeight: 260,
              overflowY: 'auto',
              padding: 12,
              borderRadius: 12,
              background: 'rgba(10, 18, 28, 0.55)',
              border: '1px solid rgba(255,255,255,0.08)',
              marginBottom: 14,
            }}
          >
            {d.history.map((line, idx) => {
              const isMe = line.speaker === 'Siz';
              return (
                <div
                  key={idx}
                  style={{
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '86%',
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: isMe ? 'rgba(43, 179, 192, 0.22)' : 'rgba(255, 255, 255, 0.08)',
                    border: `1px solid ${isMe ? 'rgba(43, 179, 192, 0.45)' : 'rgba(255,255,255,0.1)'}`,
                  }}
                >
                  <div className="k" style={{ fontSize: 11, opacity: 0.75, marginBottom: 2 }}>{line.speaker}</div>
                  <div style={{ fontSize: 14, lineHeight: 1.4 }}>{line.text}</div>
                </div>
              );
            })}
          </div>

          <div className="list" style={{ gap: 8 }}>
            {d.choices.map((c) => (
              <button key={c.id} className="li" onClick={() => chooseDialogue(c.id)} style={{ textAlign: 'left', padding: '10px 14px' }}>
                <b>{c.label}</b>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
