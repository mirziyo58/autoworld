"""Courtyard showcase shots (real frames) + render stats, for before/after comparison.
Run: npx vite --port 5199 --strictPort ; python3 scripts/test/courtyard_shots.py <out dir> [chrome] [preset]"""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
OUT = sys.argv[1].rstrip('/') + '/'; CHROME = sys.argv[2] if len(sys.argv) > 2 else None
PRESET = sys.argv[3] if len(sys.argv) > 3 else 'medium'
URL = os.environ.get('UZ_URL', 'http://localhost:5199/')
PRE = {'low': dict(resolutionScale=0.8, shadows=0, renderDistance=260, antialias=False, trafficDensity=0.5, pedestrianDensity=0.5),
       'medium': dict(resolutionScale=1, shadows=2, renderDistance=360, antialias=True, trafficDensity=0.8, pedestrianDensity=0.8)}[PRESET]
ST = dict(preset=PRESET, showFps=False, mouseSensitivity=1, invertY=False, volume=0, dynamicResolution=False, touchButtonScale=1, autoQuality=False, **PRE)
JS = r'''
window.__Y = {
  hg(){ return __game.gates.list.find(x=>x.home); },
  L(lx,lz){ const L=this.hg().lot, c=Math.cos(L.rot), s=Math.sin(L.rot); return {x:L.ox+lx*c+lz*s, z:L.oz-lx*s+lz*c}; },
  step(s){ const g=__game; g.skipRender=true; for (let i=0;i<Math.round(s*30);i++) g.frame(1/30); },
  cam(ax,ay,az,bx,by,bz){ const g=__game, a=this.L(ax,az), b=this.L(bx,bz), y=this.gy; g.skipRender=true; g.frame(1/30);
    g.camera.position.set(a.x,y+ay,a.z); g.camera.lookAt(b.x,y+by,b.z); g.camera.updateMatrixWorld(); g.skipRender=false; g.renderFrame(0.016); g.skipRender=true;
    return {calls:g.perf.calls, triangles:g.perf.triangles, night:+g.env.state.night.toFixed(2)}; },
};
true;'''
async def main():
    os.makedirs(OUT, exist_ok=True); stats = {}
    async with async_playwright() as p:
        night_probe = []
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        ctx = await b.new_context(viewport={'width':1280,'height':720})
        await ctx.add_init_script("localStorage.setItem('uzbek-life:settings', %s);" % json.dumps(json.dumps(ST)))
        pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        E = pg.evaluate
        await pg.goto(URL, timeout=120000)
        await pg.wait_for_function('window.__game && window.__game.ready', timeout=240000)
        await E("cancelAnimationFrame(__game.raf); __game.skipRender=true; true")
        await pg.wait_for_function('window.__game.catalogIds && window.__game.homeProps.ready', timeout=240000)
        await E("__game.startNew(); __store.setState({panel:null}); true")
        await pg.wait_for_function('window.__game.vehicle && window.__game.vehicle.usesLicensedModel', timeout=120000)
        await E(JS)
        # Joshqin out of the frame (inside the house), time 10:30
        await E("(() => { const g=__game; g.minutes=10.5*60; const p=__Y.L(-30,-6); g.player.place(p.x,p.z,0); __Y.step(3); __Y.gy=__Y.hg().lot.gy; __Y.w=__Y.hg().lot.w; __Y.d=__Y.hg().lot.d; return true; })()")
        info = await E("({w:__Y.w, d:__Y.d})"); print('lot', info, flush=True)
        W = "__Y.w/2"
        views = [
            ('y1_gate_to_house', f"__Y.cam({W}-2.6, 1.65, 5.4, {W}, 1.8, 16)"),
            ('y2_ayvon', f"__Y.cam({W}-3.8, 1.6, 11.0, {W}+0.5, 2.3, 13.6)"),
            ('y3_pergola', f"__Y.cam({W}-0.4, 1.7, 7.6, {W}+5.2, 1.8, 9.6)"),
            ('y4_aerial', f"__Y.cam({W}, 13, -7, {W}, 0, 11)"),
            ('y5_house_to_gate', f"__Y.cam({W}+0.2, 1.7, 13.7, {W}+0.6, 1.2, 3)"),
            ('y7_vine_up', f"__Y.cam({W}+3.0, 1.45, 6.4, {W}+5.0, 2.9, 9.2)"),
        ]
        for name, js in views:
            t=time.time(); stats[name] = await E(js); await pg.screenshot(path=OUT+name+'.png'); print('shot', name, stats[name], round(time.time()-t,1), flush=True)
        await E("(() => { __game.minutes=19.6*60; __Y.step(4); return true; })()")
        t=time.time(); stats['y6_evening'] = await E(f"__Y.cam({W}-1.2, 1.7, 7.0, {W}+0.8, 1.8, 18)"); await pg.screenshot(path=OUT+'y6_evening.png'); print('shot y6', stats['y6_evening'], round(time.time()-t,1), flush=True)
        await E("(() => { __game.minutes=21*60; __Y.step(2); return true; })()")
        t=time.time(); stats['y8_ayvon_night'] = await E(f"__Y.cam({W}-2.8, 1.6, 10.6, {W}+0.4, 2.0, 14.3)"); await pg.screenshot(path=OUT+'y8_ayvon_night.png'); print('shot y8', stats['y8_ayvon_night'], round(time.time()-t,1), flush=True)
        if os.environ.get('SEASONS'):
            for sk in ['kuz', 'qish']:
                await E("(() => { __season.override='%s'; __game.minutes=10.5*60; __Y.step(1); return true; })()" % sk)
                st = await E(f"__Y.cam({W}+3.0, 1.45, 6.4, {W}+5.0, 2.9, 9.2)")
                st.update(await E("({leaves:__game.homeProps.courtyard.leaves.visible, grapes:__game.homeProps.courtyard.bunches.visible, tint:'#'+__game.homeProps.courtyard.leafMat.color.getHexString()})"))
                stats['y9_vine_'+sk] = st; await pg.screenshot(path=OUT+'y9_vine_'+sk+'.png'); print('shot y9', sk, st, flush=True)
            await E("(() => { __season.override=null; return true; })()")
        stats['page_errors'] = errs; print('page errors', errs[:5])
        json.dump(stats, open(OUT+'courtyard_stats.json','w'), indent=1)
        await b.close()
asyncio.run(main())
