"""Real in-game screenshots for docs/screenshots (Playwright + headless Chromium).
The simulation is stepped without drawing; one frame is rendered per screenshot (software GPU frames take seconds).
Run:  npx vite --port 5199 --strictPort   then   python3 scripts/test/visual_screenshots.py <out dir> [chrome path]"""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
OUT = sys.argv[1].rstrip('/') + '/'
CHROME = sys.argv[2] if len(sys.argv) > 2 else None
URL = os.environ.get('UZ_URL', 'http://localhost:5199/')
JS = r'''
window.__T = {
  hg(){ return __game.gates.list.find(x=>x.home); },
  L(lx,lz){ const L=this.hg().lot, c=Math.cos(L.rot), s=Math.sin(L.rot); return {x:L.ox+lx*c+lz*s, z:L.oz-lx*s+lz*c}; },
  step(s){ const g=__game; g.skipRender=true; for (let i=0;i<Math.round(s*30);i++) g.frame(1/30); },
  // render one real frame through the game's own post-processing pipeline, from a free camera
  shot(px,py,pz,tx,ty,tz){ const g=__game; g.skipRender=true; g.frame(1/30); g.camera.position.set(px,py,pz); g.camera.lookAt(tx,ty,tz); g.camera.updateMatrixWorld(); g.skipRender=false; g.renderFrame(0.016); g.skipRender=true; return {calls:g.perf.calls, triangles:g.perf.triangles}; },
  cam(ax,ay,az,bx,by,bz){ const a=this.L(ax,az), b=this.L(bx,bz), y=this.gy; return this.shot(a.x,y+ay,a.z,b.x,y+by,b.z); },
  around(x,y,z,h,back,up,side,lookUp){ const fx=Math.sin(h), fz=Math.cos(h), lx=Math.cos(h), lz=-Math.sin(h); return this.shot(x-fx*back+lx*side, y+up, z-fz*back+lz*side, x, y+lookUp, z); },
};
true;'''
async def main():
    os.makedirs(OUT, exist_ok=True)
    stats = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width':1280,'height':720})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        E = pg.evaluate
        await pg.goto(URL)
        await pg.wait_for_function('window.__game && window.__game.ready', timeout=240000)
        await E("cancelAnimationFrame(__game.raf); __game.skipRender = true; true")
        await pg.wait_for_function('window.__game.catalogIds && window.__game.npcs && window.__game.homeProps.ready', timeout=240000)
        await E("__game.startNew(); __store.setState({panel:null}); true")
        await pg.wait_for_function('window.__game.vehicle && window.__game.vehicle.usesLicensedModel', timeout=120000)
        await E(JS)
        await E("__T.step(2); __T.gy = __game.player.y; __T.w = __T.hg().lot.w; true")
        print('state', await E("({car: __game.vehicle.spec.name, licensed: __game.vehicle.usesLicensedModel, props: __game.homeProps.loaded, cash: __store.getState().cash})"), flush=True)
        async def shot(name, js):
            t = time.time(); r = await E(js); await pg.screenshot(path=OUT + name); stats[name] = r
            print('shot', name, r, round(time.time() - t, 1), 's', flush=True)
        W = "__T.w/2"
        await shot('a1_courtyard_from_ayvon.png', f"__T.cam({W}-4.2, 2.1, 12.3, {W}+2.5, 0.9, 6.5)")
        await shot('a9_tapchan_pergola.png', f"__T.cam({W}+1.6, 1.8, 11.6, {W}+5.2, 0.9, 7.8)")
        await shot('a2_courtyard_aerial.png', f"__T.cam({W}, 13, -7, {W}, 0, 11)")
        await shot('a3_car_closeup.png', f"__T.cam({W}+3.6, 1.5, 12.2, {W}, 0.6, 8.2)")
        await shot('a4_sitting_area.png', f"__T.cam({W}-1.5, 1.7, 13.5, 2.5, 0.5, 8)")
        await shot('a5_street_gate_closed.png', f"__T.cam({W}-7, 1.8, -6.5, {W}+1, 1.3, 4.7)")
        await E(f"(() => {{ const g=__game, hg=__T.hg(); const p=__T.L({W}+1.2, 6.6); g.player.place(p.x, p.z, hg.rot+Math.PI); g.gates.toggle(hg); __T.step(2.5); return true; }})()")
        await shot('a6_street_gate_open.png', f"__T.cam({W}+1.5, 1.7, -7.5, {W}, 1.0, 6)")
        await shot('a8_street_view.png', f"__T.cam(-9, 2.2, -3.2, {W}+6, 1.2, 3)")
        await E("(() => { const g=__game; g.beginEnter(g.vehicle); for (let i=0;i<300 && g.entering;i++) g.frame(1/30); __T.step(0.7); return g.inVehicle; })()")
        await shot('a7_driver_seated.png', f"__T.cam({W}+3.3, 1.25, 7.2, {W}, 0.75, 8.0)")
        await E("__game.exitVehicle(true); __T.step(0.5); true")
        for season, weather, name in [('kuz','wind','b1_season_autumn.png'), ('qish','fog','b2_season_winter_fog.png'), ('yoz','dust','b3_season_summer_dust.png'), ('bahor','rain','b4_season_spring_rain.png')]:
            await E(f"__season.override='{season}'; __store.setState({{weather:'{weather}'}}); __T.step(6); true")
            await shot(name, f"__T.cam({W}-8, 2.4, -7, {W}+2, 1.6, 5)")
        await E("__season.override=null; __store.setState({weather:'clear'}); __T.step(6); true")
        for ev, name in [('navruz','c1_event_navruz.png'), ('toy','c2_event_toy.png')]:
            await E(f"__game.cultural.start('{ev}'); __T.step(0.5); (() => {{ const c=__game.cultural.place; __game.player.place(c.x+13, c.z+13, 0); __T.step(2.5); return true; }})()")
            await shot(name, "(() => { const c=__game.cultural.place, y=__game.player.y; return __T.shot(c.x+15, y+6, c.z+15, c.x, y+1, c.z); })()")
            await E("__game.cultural.stop(); __T.step(0.3); true")
        r = await E("(() => { const g=__game; const hg=__T.hg(); const p=__T.L(__T.w/2,-4); g.player.place(p.x,p.z,0); g.minutes=8*60; __T.step(3); const o=g.npcs.list.find(n=>n.body); if(!o) return null; const q=o.body.root.position; g.player.place(q.x+1.6, q.z+0.8, Math.atan2(-1.6,-0.8)); __T.step(0.4); if (g.interaction) g.interaction.run(); __T.step(0.6); return o.name; })()")
        print('npc', r, flush=True)
        if r: await shot('d1_npc_talk.png', "(() => { const g=__game, p=g.player; return __T.around(p.x, p.y, p.z, p.heading, 3.6, 1.7, 1.4, 1.1); })()")
        # UI screens (DOM over the last rendered frame)
        await E("__store.getState().setPanel('phone'); true"); await pg.wait_for_timeout(600)
        clk = "(t) => { const b=[...document.querySelectorAll('.phone-apps button')].find(x=>x.textContent.includes(t)); if(b) b.click(); return !!b; }"
        for app, name in [('Xabarlar','e1_phone_messages.png'), ('Ishlar','e2_phone_jobs.png'), ('Garaj','e3_garage_tuning.png')]:
            await pg.evaluate(clk, app); await pg.wait_for_timeout(500); await pg.screenshot(path=OUT + name)
        await E("(() => { const c=document.querySelector('.shell.phone .content'); if (c) c.scrollTop = c.scrollHeight; return true; })()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + 'e4_garage_tuning_extra.png')
        json.dump(stats, open(OUT + 'render_stats.json', 'w'), indent=1)
        print('page errors', errs[:5], flush=True)
        await b.close()
asyncio.run(main())
