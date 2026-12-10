"""Render-cost profile: draw calls and triangles per scene branch at the home street view, per graphics preset.
Run: npx vite --port 5199 --strictPort ; python3 scripts/test/profile_render.py <out.json> [chrome] [presets csv]"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
OUT = sys.argv[1]; CHROME = sys.argv[2] if len(sys.argv) > 2 else None
PRESETS = (sys.argv[3] if len(sys.argv) > 3 else 'low,medium').split(',')
KEY = 'uzbek-life:settings'
URL = os.environ.get('UZ_URL', 'http://localhost:5199/')
JS = r'''
window.__P = {
  hg(){ return __game.gates.list.find(x=>x.home); },
  L(lx,lz){ const L=this.hg().lot, c=Math.cos(L.rot), s=Math.sin(L.rot); return {x:L.ox+lx*c+lz*s, z:L.oz-lx*s+lz*c}; },
  render(view){ const g=__game, w=this.hg().lot.w, y=g.player.y; const V={street:[[-9,2.2,-3.2],[w/2+6,1.2,3]], yard:[[w/2-4.2,2.1,12.3],[w/2+2.5,0.9,6.5]], gate:[[w/2-7,1.8,-6.5],[w/2+1,1.3,4.7]]}[view];
    g.skipRender=true; g.frame(1/30); const a=this.L(V[0][0],V[0][2]), b=this.L(V[1][0],V[1][2]); g.camera.position.set(a.x,y+V[0][1],a.z); g.camera.lookAt(b.x,y+V[1][1],b.z); g.camera.updateMatrixWorld();
    g.skipRender=false; const t0=performance.now(); g.renderFrame(0.016); const ms=performance.now()-t0; g.skipRender=true; return {calls:g.perf.calls, tris:g.perf.triangles, ms:Math.round(ms)}; },
  // cost of each branch = full frame minus the frame with that branch hidden
  branches(view){ const g=__game; const base=this.render(view); const out={}; const seen=[];
    const visit=(o,name)=>{ if(!o.visible) return; o.visible=false; const r=this.render(view); o.visible=true; const dc=base.calls-r.calls, dt=base.tris-r.tris; if (dc>3||dt>3000) out[name]={calls:dc,tris:dt}; };
    g.scene.children.forEach((o,i)=>{ const n=(o.name||o.type)+'#'+i; if (o.children.length>3 && (o.name==='world'||o===g.world.group)) o.children.forEach((c,j)=>visit(c,'world/'+(c.name||c.type)+'#'+j)); else visit(o,n); });
    return {base, out}; },
};
true;'''
async def main():
    res = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for preset in PRESETS:
            ctx = await b.new_context(viewport={'width':1280,'height':720})
            P = {'low': dict(resolutionScale=0.8, shadows=0, renderDistance=260, antialias=False, trafficDensity=0.5, pedestrianDensity=0.5),
                 'medium': dict(resolutionScale=1, shadows=2, renderDistance=360, antialias=True, trafficDensity=0.8, pedestrianDensity=0.8),
                 'high': dict(resolutionScale=1, shadows=3, renderDistance=650, antialias=True, trafficDensity=1, pedestrianDensity=1)}[preset]
            st = dict(preset=preset, showFps=False, mouseSensitivity=1, invertY=False, volume=0, dynamicResolution=False, touchButtonScale=1, autoQuality=False, **P)
            await ctx.add_init_script("localStorage.setItem(%s, %s);" % (json.dumps(KEY), json.dumps(json.dumps(st))))
            pg = await ctx.new_page()
            await pg.goto(URL)
            await pg.wait_for_function('window.__game && window.__game.ready', timeout=240000)
            await pg.evaluate("cancelAnimationFrame(__game.raf); __game.skipRender=true; true")
            await pg.wait_for_function('window.__game.catalogIds && window.__game.npcs && window.__game.homeProps.ready', timeout=240000)
            cur = await pg.evaluate("__store.getState().settings.preset")
            await pg.evaluate("__game.startNew(); __store.setState({panel:null}); true")
            await pg.wait_for_function('window.__game.vehicle && window.__game.vehicle.usesLicensedModel', timeout=120000)
            await pg.evaluate(JS); await pg.evaluate("__game.skipRender=true; for(let i=0;i<90;i++) __game.frame(1/30); true")
            r = {'preset_active': cur, 'views': {}}
            for v in ['street','yard','gate']:
                r['views'][v] = await pg.evaluate(f"__P.render('{v}')")
                await pg.screenshot(path=OUT.replace('.json', f'_{preset}_{v}.png'))
            if '--branches' in sys.argv: r['branches'] = await pg.evaluate("__P.branches('street')")
            res[preset] = r; print(preset, json.dumps(r)[:1500], flush=True)
            await ctx.close()
        await b.close()
    json.dump(res, open(OUT,'w'), indent=1)
asyncio.run(main())
