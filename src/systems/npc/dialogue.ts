import type { DialogueChoice, DialogueSession, Vec2 } from '@/types';
import type { NPC } from '@/game/npc/NPCManager';
import type { Ped } from '@/game/npc/Pedestrians';
import { ROLE_NAMES } from '@/game/npc/NPCSchedule';
import { POIS } from '@/game/world/cityLayout';
import { STATION } from '@/game/world/guzor/network';
import { earn } from '@/systems/economy/economy';
import { useGame } from '@/stores/gameStore';
import { formatSom, pick } from '@/utils/math';

export interface DialogueTarget {
  key: string;
  name: string;
  roleLabel: string;
  placeLabel: string;
  pos: Vec2;
  onEnd?: () => void;
}

let activeTarget: DialogueTarget | null = null;
let jasurHandlers: { onAccept: () => void; onRefuse: () => void } | null = null;
const rewardedPeople = new Set<string>();

const GREETINGS = [
  'Assalomu alaykum! G‘uzor ko‘chalarida yaxshi yuribsizmi?',
  'Salom, birodar! Bugun ob-havo ham, kayfiyat ham ajoyib-a?',
  'Assalomu alaykum! Ishlaringiz joyidami?',
  'Xush ko‘rdik! Shahar bo‘ylab qayerga yo‘l oldingiz?',
];

const TOWN_NEWS = [
  'Bugun vokzaldan poyezd vaqtida o‘tyapti — shlagbaum tushganda ehtiyot bo‘ling!',
  'Avtosalonda yangi mashinalar, elektromobil BYD va tez yuradigan skuterlar ham bor ekan.',
  'Hovli atrofida va bozor oldida bo‘sh velik va skuterlar turibdi, minishingiz mumkin.',
  'Mehnat birjasida endi har oy 100 000 so‘mdan 1 600 000 so‘mgacha oylik beradigan ishlar ochilgan!',
];

const WORK_TIPS = [
  'Agar tezkor pul kerak bo‘lsa, velik yoki skuter bilan kuryerlik qilib ko‘ring — tiqilinchda ham tez yetasiz!',
  'Har oylik maoshli ishga kirsangiz, barqaror daromadingiz bo‘ladi va qo‘shimchasiga kunlik topshiriqlarni ham bajaraverasiz.',
  'Taksi ishida qimmatroq mashina — masalan Malibu, Kia K5 yoki Prado bilan ancha ko‘p haq olasiz.',
  'Vokzaldan yuk yoki pochta tashish hozir juda daromadli bo‘lib qolgan.',
];

const BASE_CHOICES: DialogueChoice[] = [
  { id: 'news', label: 'Shaharda nima gaplar?' },
  { id: 'work', label: 'Daromad va ish bo‘yicha maslahat bering' },
  { id: 'gps', label: 'Yaqin joy yoki vokzal qayerga?' },
  { id: 'gift', label: 'Kichik yordam bera olasizmi?' },
  { id: 'bye', label: 'Rahmat, xayr!' },
];

export function fromResident(n: NPC, onEnd?: () => void): DialogueTarget {
  return {
    key: `npc:${n.id}`,
    name: n.name,
    roleLabel: ROLE_NAMES[n.role],
    placeLabel: n.plan.label || 'mahalla',
    pos: { ...n.pos },
    onEnd,
  };
}

export function fromPedestrian(p: Ped, onEnd?: () => void): DialogueTarget {
  return {
    key: `ped:${p.id}:${p.name}`,
    name: p.name,
    roleLabel: p.role,
    placeLabel: 'ko‘chada sayrda',
    pos: { x: p.x, z: p.z },
    onEnd,
  };
}

export function startDialogue(target: DialogueTarget) {
  activeTarget = target;
  const session: DialogueSession = {
    npcName: target.name,
    roleLabel: target.roleLabel,
    placeLabel: target.placeLabel,
    history: [{ speaker: target.name, text: pick(Math.random, GREETINGS) }],
    choices: BASE_CHOICES,
    ended: false,
  };
  useGame.setState({ dialogue: session, panel: 'dialogue' });
}

export function startJasurBriefing(opts: {
  address: string;
  jobTitle: string;
  briefText: string;
  onAccept: () => void;
  onRefuse: () => void;
}) {
  activeTarget = {
    key: 'jasur',
    name: 'Jasur aka',
    roleLabel: 'Ish boshqaruvchi',
    placeLabel: opts.address,
    pos: { x: 0, z: 0 },
  };
  jasurHandlers = { onAccept: opts.onAccept, onRefuse: opts.onRefuse };
  const session: DialogueSession = {
    npcName: 'Jasur aka',
    roleLabel: `Ish boshqaruvchi · ${opts.jobTitle}`,
    placeLabel: opts.address,
    mode: 'jasur',
    history: [
      { speaker: 'Jasur aka', text: `Manzil: ${opts.address}. Xush kelibsiz!` },
      { speaker: 'Jasur aka', text: opts.briefText },
    ],
    choices: [
      { id: 'jasur_accept', label: 'Xo‘p, Jasur aka — aytganingizni bajaraman' },
      { id: 'jasur_refuse', label: 'Yo‘q, aytganingizni qilmayman (rad etish)' },
    ],
    ended: false,
  };
  useGame.setState({ dialogue: session, panel: 'dialogue' });
}

export function chooseDialogue(choiceId: string) {
  const s = useGame.getState();
  const d = s.dialogue;
  if (!d || !activeTarget) return;

  if (d.mode === 'jasur') {
    const h = jasurHandlers;
    jasurHandlers = null;
    activeTarget = null;
    useGame.setState({ dialogue: null, panel: s.panel === 'dialogue' ? null : s.panel });
    if (choiceId === 'jasur_accept') h?.onAccept();
    else h?.onRefuse();
    return;
  }

  const choice = d.choices.find((c) => c.id === choiceId);
  if (!choice) return;

  const history = [...d.history, { speaker: 'Siz', text: choice.label }];

  if (choiceId === 'bye') {
    history.push({ speaker: activeTarget.name, text: 'Oq yo‘l! Yana uchrashguncha salomat bo‘ling!' });
    useGame.setState({ dialogue: { ...d, history, choices: [], ended: true } });
    window.setTimeout(() => closeDialogue(), 650);
    return;
  }

  let reply = '';
  if (choiceId === 'news') {
    reply = pick(Math.random, TOWN_NEWS);
  } else if (choiceId === 'work') {
    reply = pick(Math.random, WORK_TIPS);
  } else if (choiceId === 'gps') {
    const spots = [
      { name: 'G‘uzor temir yo‘l vokzali', pos: { x: STATION.x, z: STATION.z + 18 } },
      ...POIS.filter((p) => ['dealership', 'jobs', 'bazaar', 'osh'].includes(p.kind)).map((p) => ({ name: p.name, pos: p.pos })),
    ];
    const spot = pick(Math.random, spots);
    if (spot) {
      useGame.setState({ waypoint: spot.pos });
      reply = `«${spot.name}» tomon yo‘lni xaritangizda GPS orqali belgilab berdim. Marhamat!`;
      s.notify(`GPS belgilandi: ${spot.name}`, 'info');
    } else {
      reply = 'To‘g‘riga yursangiz markaziy ko‘chaga chiqasiz.';
    }
  } else if (choiceId === 'gift') {
    if (rewardedPeople.has(activeTarget.key)) {
      reply = 'Hozirgina choy-chaqa bergandim-ku, do‘stim! Qolganini Mehnat birjasidan ishlab toping.';
    } else {
      rewardedPeople.add(activeTarget.key);
      if (Math.random() < 0.72) {
        const bonus = (15 + Math.floor(Math.random() * 6) * 5) * 1000;
        earn(bonus, `${activeTarget.name}dan yordam`);
        reply = `Albatta! Mana sizga yo‘lkira uchun ${formatSom(bonus)} — unumli foydalaning.`;
        s.notify(`${activeTarget.name}: +${formatSom(bonus)}`, 'good');
      } else {
        const energy = Math.min(100, s.energy + 18);
        useGame.setState({ energy });
        reply = 'Menda bir oz issiq non va choy bor edi, oling — kuchingizga kuch qo‘shilsin!';
        s.notify('Kuch-quvvat +18%', 'good');
      }
    }
  }

  history.push({ speaker: activeTarget.name, text: reply });
  useGame.setState({ dialogue: { ...d, history } });
}

export function closeDialogue() {
  if (useGame.getState().dialogue?.mode === 'jasur') return;
  activeTarget?.onEnd?.();
  activeTarget = null;
  jasurHandlers = null;
  const s = useGame.getState();
  useGame.setState({ dialogue: null, panel: s.panel === 'dialogue' ? null : s.panel });
}
