"""UZBEK LIFE gameplay logic test (Playwright + headless Chromium).
Steps the simulation at 30 Hz WITHOUT drawing (Game.skipRender) so time-dependent systems can be checked on a software GPU.
Run:  npx vite --port 5199 --strictPort   then   python3 scripts/test/gameplay_logic_test.py [chrome path]
Writes test-results/logic.json. Exit code 1 if any section fails."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
URL = os.environ.get('UZ_URL', 'http://localhost:5199/')
CHROME = sys.argv[1] if len(sys.argv) > 1 else None
R = {}
JS = r'''
window.__X = {
  step(s){ const g=__game; g.skipRender=true; for (let i=0;i<Math.round(s*30);i++) g.frame(1/30); },
  hg(){ return __game.gates.list.find(x=>x.home); },
  L(lx,lz){ const L=this.hg().lot, c=Math.cos(L.rot), s=Math.sin(L.rot); return {x:L.ox+lx*c+lz*s, z:L.oz-lx*s+lz*c}; },
  loc(p){ const L=this.hg().lot, dx=p.x-L.ox, dz=p.z-L.oz, c=Math.cos(L.rot), s=Math.sin(L.rot); return {x:dx*c-dz*s, z:dx*s+dz*c}; },
  // real throttle, then real brake; the brake is released as soon as the car stops or starts rolling back (held brake = reverse gear in this game)
  drive(maxS, stopZ){ const g=__game, v=g.dv; let maxZ=-99, phase='acc', prev=-99; g.input.setButton('accelerate', true);
    for (let i=0;i<maxS*30;i++){ const z=this.loc(v.physics).z; maxZ=Math.max(maxZ,z);
      if (phase==='acc' && z>stopZ){ g.input.setButton('accelerate', false); g.input.setButton('brake', true); phase='brake'; }
      else if (phase==='brake' && (v.physics.speedKmh<1.5 || z<prev-0.002)) break;
      prev=z; g.frame(1/30); }
    g.input.setButton('accelerate', false); g.input.setButton('brake', false); g.input.setButton('handbrake', true); this.step(1); g.input.setButton('handbrake', false); this.step(0.3);
    return {maxZ:+maxZ.toFixed(2), z:+this.loc(v.physics).z.toFixed(2), x:+this.loc(v.physics).x.toFixed(2), speed:+v.physics.speedKmh.toFixed(1)}; },
  mission(){ const g=__game; for (let k=0;k<40;k++){ const m=__store.getState().mission; if(!m) return true; const s=m.steps[m.stepIndex];
      if (s.requireVehicle){ if(!g.inVehicle){ g.vehicle.place(s.pos.x, s.pos.z, 0); g.enterVehicle(g.vehicle);} g.dv.place(s.pos.x+0.4, s.pos.z, g.dv.physics.heading); }
      else { if (g.inVehicle && s.requireOnFoot) g.exitVehicle(true); if (g.inVehicle) g.dv.place(s.pos.x+0.4, s.pos.z, g.dv.physics.heading); else g.player.place(s.pos.x+0.3, s.pos.z, 0); }
      __store.setState({panel:null}); this.step(s.hold+0.7); }
    return !__store.getState().mission; },
  places(){ const c={}; __game.npcs.list.forEach(n=>{ const k=n.plan.place+(n.plan.indoors?'(in)':''); c[k]=(c[k]||0)+1; }); return c; },
};
true;'''
def bad(v):
    return isinstance(v, dict) and ('error' in v or v.get('pass') is False)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':640,'height':360})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        E = pg.evaluate
        async def sec(name, js):
            try:
                R[name] = await E(js)
            except Exception as ex:
                R[name] = {'error': str(ex)[:300]}
            print('FAIL' if bad(R[name]) else 'OK  ', name, json.dumps(R[name], ensure_ascii=False)[:460], flush=True)
        await pg.goto(URL)
        await pg.wait_for_function('window.__game && window.__game.ready', timeout=240000)
        await E("cancelAnimationFrame(__game.raf); __game.skipRender=true; true")
        await pg.wait_for_function('window.__game.npcAvatars && window.__game.npcAvatars.length >= 3 && window.__game.catalogIds', timeout=200000)
        await E(JS)
        await E("__game.startNew(); __store.setState({panel:null}); true"); await pg.wait_for_timeout(1500); await E("__X.step(1); true")
        await sec('01_new_game', "(() => { const s=__store.getState(), g=__game; const r={cash:s.cash, bank:s.bank, car:g.vehicle.spec.name, homeGateOpen:__X.hg().open, npcIdentities:g.npcs.list.length, prompt:g.interaction&&g.interaction.label}; r.pass = s.cash+s.bank===1000000000 && !r.homeGateOpen && r.npcIdentities>=20; return r; })()")
        await sec('02_gate_on_foot', "(() => { const g=__game, hg=__X.hg(), w=hg.lot.w; const p=__X.L(w/2, 6.3); g.player.place(p.x,p.z,hg.rot+Math.PI); __X.step(0.5); const label=g.interaction&&g.interaction.label; g.interaction.run(); __X.step(2.5); const opened=[hg.open, hg.t, hg.colKey]; const l2=g.interaction&&g.interaction.label; g.interaction.run(); __X.step(2.5); const r={label, opened, label2:l2, closedAgain:[hg.open, hg.t, hg.colKey]}; r.pass = opened[0]===true && opened[1]===1 && hg.open===false && hg.t===0 && hg.colKey==='closed'; return r; })()")
        await sec('03_closed_gate_blocks_car', "(() => { const g=__game, hg=__X.hg(), w=hg.lot.w, v=g.vehicle; const p=__X.L(w/2,-7); v.place(p.x,p.z,hg.rot); g.player.place(p.x+2,p.z,0); g.enterVehicle(v); __X.step(0.5); const r=__X.drive(4, 99); return {...r, pass: r.maxZ < 4.5}; })()")
        await sec('04_open_from_car_drive_in_park', "(() => { const g=__game, hg=__X.hg(), w=hg.lot.w, v=g.vehicle; const p=__X.L(w/2,-7); v.place(p.x,p.z,hg.rot); __X.step(0.4); const act=g.vehicleAction&&g.vehicleAction.label; if(!g.vehicleAction) return {error:'no gate action offered in the car', dist: Math.hypot(v.physics.x-hg.center.x, v.physics.z-hg.center.z)}; g.vehicleAction.run(); __X.step(2.5); const r=__X.drive(8, 0.5); const inPad=g.gates.inPad(hg.id,{x:v.physics.x,z:v.physics.z}); g.exitVehicle(false); __X.step(1.5); const notes=__store.getState().notifications.map(n=>n.text); const o={action:act, gateOpen:hg.open, ...r, inPad, parkedNotice: notes.some(t=>/hovlida/.test(t)), saved: !!localStorage.getItem('uzbek-life:save')}; o.pass = hg.open && inPad && o.parkedNotice && o.saved; return o; })()")
        await sec('05_tuning', "(() => { const s=__store.getState(), v=s.vehicles[0], t0=s.cash+s.bank; const a=__tuning.buyTier(v.uid,'brakes'), b=__tuning.buyTier(v.uid,'tires'), c=__tuning.setOption(v.uid,'suspension',2), d=__tuning.setOption(v.uid,'lights',2); __X.step(0.3); const s2=__store.getState(), v2=s2.vehicles[0], ph=__game.vehicle.physics; const r={bought:[a,b,c,d], spent:t0-(s2.cash+s2.bank), car:{brakes:v2.brakes,tires:v2.tires,suspension:v2.suspension,lights:v2.lights}, physics:{brakeMul:ph.brakeMul, tires:ph.tires}}; r.pass = a&&b&&c&&d && r.spent>0 && ph.brakeMul>1 && ph.tires===1; return r; })()")
        for job in ['taxi','delivery','courier','mechanic','farmer','cargo','workshop','shop','event']:
            await sec('06_job_'+job, f"(() => {{ const g=__game, s=__store.getState(), c0=s.cash+s.bank; if (s.mission) return {{error:'mission still active: '+s.mission.title}}; if (!g.inVehicle) g.enterVehicle(g.vehicle); const ok=__startJob('{job}', {{pos:{{x:g.dv.physics.x,z:g.dv.physics.z}}, inVehicle:true, vehicleSpecId:g.vehicle.owned.specId}}); const m=__store.getState().mission; const steps=m?m.steps.length:0; const done=!!ok && __X.mission(); const s2=__store.getState(); const r={{started:!!ok, steps, done, earned:(s2.cash+s2.bank)-c0, stat:s2.jobStats['{job}']||0}}; r.pass = r.started && r.done && r.earned>0; return r; }})()")
        await sec('07_npc_schedule', "(() => { const g=__game; if (g.inVehicle) g.exitVehicle(true); const hg=__X.hg(); const p=__X.L(hg.lot.w/2,-4); g.player.place(p.x,p.z,0); const out={}; for (const [k,h] of [['07:30',7.5],['10:00',10],['13:00',13],['16:30',16.5],['19:30',19.5],['23:00',23]]) { g.minutes=h*60; __store.setState({weather:'clear'}); __X.step(1.2); out[k]={...__X.places(), bodies:g.npcs.bodies}; } g.minutes=10*60; __store.setState({weather:'rain'}); __X.step(1.2); out['10:00 rain']={...__X.places(), bodies:g.npcs.bodies}; __store.setState({weather:'clear'}); out.pass = (out['10:00'].work||0) > 10 && (out['13:00'].lunch||0) > 5 && (out['23:00']['home(in)']||0) === g.npcs.list.length && JSON.stringify(out['07:30'])!==JSON.stringify(out['16:30']); return out; })()")
        await sec('08_npc_walk_and_talk', "(() => { const g=__game; g.minutes=8*60; __X.step(1.5); let n=g.npcs.list.find(x=>x.body&&x.trip) || g.npcs.list.find(x=>x.body); if(!n) return {error:'no NPC body near the player'}; const a={x:n.body.root.position.x,z:n.body.root.position.z}; __X.step(8); const b=n.body?{x:n.body.root.position.x,z:n.body.root.position.z}:n.pos; const moved=Math.hypot(b.x-a.x,b.z-a.z); let inWall=0; for (const o of g.npcs.list) if (o.body){ const q={x:o.body.root.position.x,z:o.body.root.position.z}, q0={...q}; g.world.col.resolveCircle(q,0.25); if (Math.hypot(q.x-q0.x,q.z-q0.z)>0.12) inWall++; } const t=g.npcs.list.find(x=>x.body); if(!t) return {error:'no body to talk to'}; g.player.place(t.body.root.position.x+1.2, t.body.root.position.z+0.6, 0); __X.step(0.4); const label=g.interaction&&g.interaction.label; if (g.interaction) g.interaction.run(); __X.step(0.3); const notes=__store.getState().notifications.map(x=>x.text); const r={walker:n.name, role:n.role, movedMetres:+moved.toFixed(1), bodies:g.npcs.bodies, bodiesInsideWalls:inWall, talkPrompt:label, reply:notes[notes.length-1]}; r.pass = moved>2 && inWall===0 && /gaplashish/.test(label||''); return r; })()")
        await sec('09_seasons_weather', "(() => { const g=__game, out={}; const seen=new Set(); for (const s of ['bahor','yoz','kuz','qish']) { __season.override=s; for (const w of ['clear','cloudy','rain','fog','wind','dust']) { __store.setState({weather:w}); __X.step(1.0); const lm=g.world.leafMats[0]; out[s+'/'+w]={leaf:'#'+lm.color.getHexString(), alphaTest:lm.alphaTest, grip:+__road.grip.toFixed(2), fogFar:Math.round(g.scene.fog.far)}; seen.add(out[s+'/'+w].leaf); } } __season.override=null; __store.setState({weather:'clear', day:8}); __X.step(0.3); out.autoSeasonDay8='#'+g.world.leafMats[0].color.getHexString(); __store.setState({day:1}); out.pass = seen.size===4 && out['bahor/rain'].grip<1 && out['qish/rain'].grip<out['bahor/rain'].grip && out.autoSeasonDay8===out['yoz/clear'].leaf; return out; })()")
        for ev in ['navruz','hashar','futbol','toy','bozor']:
            await sec('10_event_'+ev, f"(() => {{ const g=__game, c=g.cultural; if (__store.getState().mission) return {{error:'mission active'}}; if (g.inVehicle) g.exitVehicle(true); c.start('{ev}'); __X.step(0.5); const active=c.active&&c.active.name, crowd=c.crowdCount, decor=c.group.children.length, rep0=c.rep, cash0=__store.getState().cash+__store.getState().bank; const p=c.place; if(!p) return {{error:'event did not start'}}; g.player.place(p.x+2,p.z+2,0); __X.step(0.4); const prompt=g.interaction&&g.interaction.label; const started=c.startTask(); const done=started&&__X.mission(); const rep=c.rep-rep0; const earned=__store.getState().cash+__store.getState().bank-cash0; c.stop(); __X.step(0.3); const r={{active, crowd, decorObjects:decor, prompt, taskStarted:started, taskDone:done, repGain:rep, earned, cleanedUp:c.group.children.length===0 && !c.active}}; r.pass = crowd>=8 && decor>crowd && started && done && rep===10 && earned>0 && r.cleanedUp; return r; }})()")
        await sec('11_save_reload', "(() => { const g=__game, hg=__X.hg(), w=hg.lot.w, v=g.vehicle; if (g.inVehicle) g.exitVehicle(true); const pad=__X.L(w/2, 8.6); v.place(pad.x,pad.z,hg.rot+Math.PI); const pp=__X.L(w/2+2.6, 8); g.player.place(pp.x,pp.z,0); if(!hg.open) g.gates.toggle(hg); __X.step(2); g.saveNow(false); const st=()=>{ const s=__store.getState(), q=g.vehicle.physics; return {cash:s.cash, bank:s.bank, car:s.vehicles[0].specId, brakes:s.vehicles[0].brakes, tires:s.vehicles[0].tires, susp:s.vehicles[0].suspension, lights:s.vehicles[0].lights, vx:+q.x.toFixed(2), vz:+q.z.toFixed(2), gateOpen:__X.hg().open, rep:g.cultural.rep, jobs:JSON.stringify(s.jobStats), day:s.day}; }; const before=st(); const raw=JSON.parse(localStorage.getItem('uzbek-life:save')); g.exitToMenu(); const ok=g.continueGame(); __store.setState({panel:null}); __X.step(1.5); const after=st(); const r={version:raw.version, loaded:ok!==false, before, after, identical: JSON.stringify(before)===JSON.stringify(after), missionLog: raw.missionLog.length, messages: raw.phone.messages.length}; r.pass = r.identical && raw.version===2 && r.missionLog>=14; return r; })()")
        await sec('12_old_v1_save', "(() => { const g=__game; const d=JSON.parse(localStorage.getItem('uzbek-life:save')); d.version=1; d.cash=12345678; d.bank=555000; for (const k of ['gates','mission','missionLog','phone','events','npcSeed']) delete d[k]; d.vehicles=d.vehicles.map(v=>{ const o={...v}; delete o.brakes; delete o.tires; delete o.suspension; delete o.lights; return o; }); g.exitToMenu(); localStorage.setItem('uzbek-life:save', JSON.stringify(d)); const ok=g.continueGame(); __store.setState({panel:null}); __X.step(1); const s=__store.getState(); const r={loaded:ok!==false, cash:s.cash, bank:s.bank, balancesKept: s.cash===12345678&&s.bank===555000, tuningDefaults:[s.vehicles[0].brakes,s.vehicles[0].tires], homeGateDefaultClosed: !__X.hg().open}; g.exitToMenu(); g.startNew(); __store.setState({panel:null}); __X.step(1); const n=__store.getState(); r.newGameAfter={cash:n.cash, bank:n.bank}; r.pass = r.balancesKept && r.tuningDefaults[0]===0 && r.homeGateDefaultClosed && n.cash===1000000000 && n.bank===0; return r; })()")
        await E("__store.getState().setPanel('phone'); true"); await pg.wait_for_timeout(500)
        apps = {}
        for name in ['Xarita','Bank','Ishlar','Avtobozor','Uylar','Xabarlar','Garaj','Sozlamalar']:
            ok = await E("(t) => { const b=[...document.querySelectorAll('.phone-apps button')].find(x=>x.textContent.includes(t)); if(b) b.click(); return !!b; }", name)
            await pg.wait_for_timeout(350)
            apps[name] = {'button': ok, 'title': await E("(() => { const h=document.querySelector('.shell.phone .content h2'); return h ? h.textContent : null; })()"), 'chars': await E("document.querySelector('.shell.phone .content').textContent.length")}
            if name == 'Bank':
                apps[name]['deposit'] = await E("(() => { const s0=__store.getState(); const b=[...document.querySelectorAll('.shell.phone .content button')].find(x=>x.textContent.trim().startsWith('+')); if(!b) return null; b.click(); const s1=__store.getState(); return {cashDelta:s1.cash-s0.cash, bankDelta:s1.bank-s0.bank}; })()")
            if name == 'Sozlamalar':
                await E("(() => { const b=[...document.querySelectorAll('.shell.phone .content button')].find(x=>x.textContent.includes('Kunduzgi')); if(b) b.click(); return true; })()"); await pg.wait_for_timeout(300)
                apps[name]['lightTheme'] = await E("!!document.querySelector('.shell.phone.light')")
            if name == 'Uylar':
                apps[name]['gpsHome'] = await E("(() => { const b=[...document.querySelectorAll('.shell.phone .content button')].find(x=>x.textContent.includes('Uyga yo')); if(!b) return null; b.click(); const s=__store.getState(); const r={waypoint:!!s.waypoint, closed:s.panel===null}; s.setPanel('phone'); return r; })()"); await pg.wait_for_timeout(400)
        dep = apps['Bank'].get('deposit') or {}; gps = apps['Uylar'].get('gpsHome') or {}
        apps['pass'] = all(a['button'] and a['chars'] > 20 for a in apps.values()) and dep.get('bankDelta', 0) > 0 and dep.get('cashDelta', 0) < 0 and bool(gps.get('waypoint')) and apps['Sozlamalar'].get('lightTheme') is True
        R['13_phone_apps'] = apps; print('FAIL' if not apps['pass'] else 'OK  ', '13_phone_apps', json.dumps(apps, ensure_ascii=False)[:900], flush=True)
        await E("__store.setState({panel:'pause'}); true"); await pg.wait_for_timeout(400)
        menu = await E("[...document.querySelectorAll('.navbtn')].map(b=>b.textContent)")
        R['14_player_menu'] = {'entries': menu, 'pass': not any(('Litsenziya' in t or '3D modellar' in t) for t in menu) and len(menu) > 5}
        print('FAIL' if not R['14_player_menu']['pass'] else 'OK  ', '14_player_menu', json.dumps(R['14_player_menu'], ensure_ascii=False), flush=True)
        R['page_errors'] = errs; print('page errors', errs[:5], flush=True)
        failed = [k for k, v in R.items() if k != 'page_errors' and bad(v)]
        R['summary'] = {'sections': len(R) - 1, 'failed': failed}
        print('SUMMARY', json.dumps(R['summary']), flush=True)
        os.makedirs('test-results', exist_ok=True); json.dump(R, open('test-results/logic.json','w'), ensure_ascii=False, indent=1)
        await b.close()
        sys.exit(1 if failed or errs else 0)
asyncio.run(main())
