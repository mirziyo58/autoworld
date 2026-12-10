"""Joshqin locomotion test: real input (joystick / sprint), body-over-capsule drift, foot-plant playback rates, lean; real screenshots.
Run: npx vite --port 5199 --strictPort ; python3 scripts/test/character_test.py <out dir> [chrome]"""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
OUT = sys.argv[1].rstrip('/') + '/'; CHROME = sys.argv[2] if len(sys.argv) > 2 else None
URL = os.environ.get('UZ_URL', 'http://localhost:5199/')
JS = r'''
window.__C = {
  step(s){ const g=__game; g.skipRender=true; for (let i=0;i<Math.round(s*30);i++) g.frame(1/30); },
  drift(s){ const g=__game, P=g.player, B=P.bones; const V=P.group.position.constructor; let max=0, sum=0, n=0; const sp=[];
    for (let i=0;i<Math.round(s*30);i++){ g.frame(1/30); const pe=(B.Pelvis||B.Hips).getWorldPosition(new V()); const d=Math.hypot(pe.x-P.x, pe.z-P.z); max=Math.max(max,d); sum+=d; n++; sp.push(P.speed); }
    const L=P.loco; return {speed:+(sp.reduce((a,b)=>a+b,0)/sp.length).toFixed(2), pelvisOffsetMax:+max.toFixed(2), pelvisOffsetAvg:+(sum/n).toFixed(2), rates:{walk:+L.walk.timeScale.toFixed(2), run:+L.run.timeScale.toFixed(2), sprint:+L.sprint.timeScale.toFixed(2)}, weights:Object.fromEntries(Object.entries(P.lw).map(([k,v])=>[k,+v.toFixed(2)])), lean:{roll:+P.avatarSource.scene.rotation.z.toFixed(3), pitch:+P.avatarSource.scene.rotation.x.toFixed(3)}}; },
  shot(side, back, up){ const g=__game, P=g.player; g.skipRender=true; g.frame(1/30); const h=P.heading, fx=Math.sin(h), fz=Math.cos(h), lx=Math.cos(h), lz=-Math.sin(h);
    g.camera.position.set(P.x - fx*back + lx*side, P.y+up, P.z - fz*back + lz*side); g.camera.lookAt(P.x, P.y+0.95, P.z); g.camera.updateMatrixWorld(); g.skipRender=false; g.renderFrame(0.016); g.skipRender=true; return true; },
};
true;'''
async def main():
    os.makedirs(OUT, exist_ok=True); res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        E = pg.evaluate
        await pg.goto(URL, timeout=120000)
        await pg.wait_for_function('window.__game && window.__game.ready', timeout=240000)
        await E("cancelAnimationFrame(__game.raf); __game.skipRender=true; true")
        await pg.wait_for_function('window.__game.catalogIds && window.__game.homeProps.ready', timeout=240000)
        await E("__game.startNew(); __store.setState({panel:null}); true"); await pg.wait_for_timeout(500)
        await E(JS)
        # open street in front of the home: stand on the road, face along it, camera yaw = heading so stick-forward = straight ahead
        await E("(() => { const g=__game, hg=g.gates.list.find(x=>x.home), L=hg.lot, c=Math.cos(L.rot), s=Math.sin(L.rot); const p={x:L.ox+(L.w/2-30)*c+(-5.5)*s, z:L.oz-(L.w/2-30)*s+(-5.5)*c}; g.player.place(p.x,p.z,L.rot+Math.PI/2); g.rig.yaw=L.rot+Math.PI/2; __C.step(1); return true; })()")
        for gait, joy, sprint in [('walk', 0.4, False), ('run', 1.0, False), ('sprint', 1.0, True)]:
            await E(f"(() => {{ const g=__game, hg=g.gates.list.find(x=>x.home), L=hg.lot, c=Math.cos(L.rot), s=Math.sin(L.rot); const p={{x:L.ox+(L.w/2-30)*c+(-5.5)*s, z:L.oz-(L.w/2-30)*s+(-5.5)*c}}; g.player.place(p.x,p.z,L.rot+Math.PI/2); g.rig.yaw=L.rot+Math.PI/2; g.input.setJoystick(0,{joy}); g.input.setButton('sprint',{str(sprint).lower()}); __C.step(1.5); return true; }})()")
            res[gait] = await E("__C.drift(1.5)"); print(gait, res[gait], flush=True)
            t=time.time(); await E("__C.shot(3.2, 0.4, 1.2)"); await pg.screenshot(path=OUT+f'c_{gait}_side.png'); print('shot', gait, round(time.time()-t,1), flush=True)
        # running turn: hold stick diagonally so Joshqin curves, measure lean
        await E("(() => { const g=__game; g.input.setButton('sprint',false); g.input.setJoystick(0,1); __C.step(1.0); for (let i=0;i<24;i++){ g.rig.yaw += 0.05; g.frame(1/30); } return true; })()")
        res['turn'] = await E("(() => { const g=__game; for (let i=0;i<6;i++){ g.rig.yaw += 0.05; g.frame(1/30); } return __C.drift(0.03); })()"); print('turn', res['turn'], flush=True)
        await E("(() => { const g=__game; g.rig.yaw += 0.05; return __C.shot(0, 4.2, 1.6); })()"); await pg.screenshot(path=OUT+'c_turn_lean_back.png')
        await E("(() => { const g=__game; g.input.setJoystick(0,0); __C.step(1.5); return true; })()")
        res['stop'] = await E("__C.drift(0.5)"); print('stop', res['stop'], flush=True)
        await E("__C.shot(-1.4, -2.6, 1.5)"); await pg.screenshot(path=OUT+'c_idle_front.png')
        res['page_errors']=errs; print('page errors', errs[:5])
        json.dump(res, open(OUT+'character_test.json','w'), indent=1)
        await b.close()
asyncio.run(main())
