"""Hero-car test: handling numbers (isolated physics, flat ground, no obstacles) + real in-game screenshots of the rigged GLB car.
Run: npx vite --port 5199 --strictPort ; python3 scripts/test/vehicle_test.py <out dir> [chrome]"""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
OUT = sys.argv[1].rstrip('/') + '/'; CHROME = sys.argv[2] if len(sys.argv) > 2 else None
URL = os.environ.get('UZ_URL', 'http://localhost:5199/')
JS = r'''
window.__V = {
  hg(){ return __game.gates.list.find(x=>x.home); },
  L(lx,lz){ const L=this.hg().lot, c=Math.cos(L.rot), s=Math.sin(L.rot); return {x:L.ox+lx*c+lz*s, z:L.oz-lx*s+lz*c}; },
  step(s){ const g=__game; g.skipRender=true; for (let i=0;i<Math.round(s*30);i++) g.frame(1/30); },
  // isolated physics run on flat ground with a no-collision world (measures the car, not the map)
  run(fn){ const v=__game.vehicle, P=v.physics; const keep={x:P.x,z:P.z,h:P.heading,vx:P.vx,vy:P.vy,yaw:P.yawRate,f:P.fuel};
    const world={ resolveCircle(){ return null; }, raycast(){ return 999; }, query(){ return []; } };
    P.place(0,0,0); P.fuel=40; const r=fn(P, (inp,dt)=>P.update(dt, inp, world, [], 0, true));
    P.place(keep.x,keep.z,keep.h); P.fuel=keep.f; return r; },
  handling(){ return this.run((P, up) => { const dt=1/60, out={};
      let t=0; while (P.speedKmh<100 && t<20){ up({throttle:1,brake:0,steer:0,handbrake:false}, dt); t+=dt; } out.t0_100=+t.toFixed(2);
      const z0=P.z, x0=P.x; t=0; while (P.speedKmh>0.5 && t<15){ up({throttle:0,brake:1,steer:0,handbrake:false}, dt); t+=dt; } out.brake100_0_m=+Math.hypot(P.z-z0,P.x-x0).toFixed(1);
      P.place(0,0,0); t=0; while (t<4){ up({throttle:1,brake:0,steer:0,handbrake:false}, dt); t+=dt; } const sp=P.speedKmh; t=0; let h0=P.heading, turned=0, minX=1e9,maxX=-1e9,minZ=1e9,maxZ=-1e9;
      while (t<12 && turned<Math.PI*2){ up({throttle:0.25,brake:0,steer:1,handbrake:false}, dt); t+=dt; turned+=Math.abs(P.yawRate||0)*dt; minX=Math.min(minX,P.x);maxX=Math.max(maxX,P.x);minZ=Math.min(minZ,P.z);maxZ=Math.max(maxZ,P.z); }
      out.circle_diameter_m=+(((maxX-minX)+(maxZ-minZ))/2).toFixed(1); out.circle_speed_kmh=+P.speedKmh.toFixed(0); out.topSpeedCap=+(P.maxV*3.6).toFixed(0); return out; }); },
  shot(px,py,pz,tx,ty,tz, after){ const g=__game; g.skipRender=true; g.frame(1/30); if (after) after(); g.camera.position.set(px,py,pz); g.camera.lookAt(tx,ty,tz); g.camera.updateMatrixWorld(); g.skipRender=false; g.renderFrame(0.016); g.skipRender=true; return true; },
  car(lx,ly,lz){ const v=__game.vehicle; v.model.root.updateMatrixWorld(true); return v.model.root.localToWorld(new v.model.root.position.constructor(lx,ly,lz)); },
  camCar(a,b,after){ const A=this.car(...a), B=this.car(...b); return this.shot(A.x,A.y,A.z,B.x,B.y,B.z,after); },
  blinkOn(){ const t0=performance.now(); while (Math.floor(performance.now()/380)%2!==0 && performance.now()-t0<500){} },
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
        await E("__game.startNew(); __store.setState({panel:null}); true")
        await pg.wait_for_function('window.__game.vehicle && window.__game.vehicle.usesLicensedModel', timeout=120000)
        await E(JS); await E("__V.step(2); true")
        res['rig'] = await E("(() => { const v=__game.vehicle, G=v.glb; return {wheels:G.wheels.length, calipersOnSteer:G.wheels.map(w=>w.steer.children.length-1), paint:G.paint.map(m=>m.name), head:G.lamps.head.length, brake:G.lamps.brake.length, left:G.lamps.left.length, right:G.lamps.right.length, doors:G.doors.map(d=>[d.node.name,d.side,d.sign]), steeringWheel:G.wheel&&G.wheel.node.name, cockpit: v.cockpit && Object.fromEntries(Object.entries(v.cockpit).map(([k,q])=>[k,[q.x,q.y,q.z].map(n=>+n.toFixed(2))])) }; })()")
        print('rig', json.dumps(res['rig']), flush=True)
        for tires, weather in [(0,'clear'),(0,'rain'),(3,'rain')]:
            await E(f"(() => {{ const v=__game.vehicle; __store.setState({{weather:'{weather}'}}); __V.step(0.3); v.physics.applyUpgrades({{...v.owned, tires:{tires}}}); return true; }})()")
            res[f'handling_tires{tires}_{weather}'] = r = await E("__V.handling()"); print('handling', tires, weather, r, flush=True)
        await E("(() => { const v=__game.vehicle; v.physics.applyUpgrades(v.owned); __store.setState({weather:'clear'}); return true; })()")
        async def shot(name, js):
            t=time.time(); await E(js); await pg.screenshot(path=OUT+name); print('shot', name, round(time.time()-t,1), flush=True)
        # put the car on the street in front of the home, nose along the street
        await E("(() => { const g=__game, hg=__V.hg(), L=hg.lot; const p=__V.L(L.w/2+2, -4.2); g.vehicle.place(p.x, p.z, L.rot+Math.PI/2); const pp=__V.L(L.w/2-6, -1); g.player.place(pp.x, pp.z, 0); __V.step(0.5); return true; })()")
        await shot('v1_front_day.png', "__V.camCar([-3.2,1.2,4.6],[0,0.55,0.3])")
        await shot('v2_rear_brake_signal_day.png', "__V.camCar([2.6,1.1,-5.2],[0,0.6,0], () => { const v=__game.vehicle; v.signal='left'; v.physics.braking=true; __V.blinkOn(); v.sync(0, 0); })")
        await shot('v3_front_wheel_steer.png', "__V.camCar([-2.4,0.7,2.9],[0.7,0.35,1.35], () => { const v=__game.vehicle; v.physics.steerAngle=0.5; v.sync(0,0); })")
        await E("(() => { const v=__game.vehicle; v.signal='none'; v.physics.steerAngle=0; v.setDoor(true); __V.step(1.2); return true; })()")
        await shot('v4_door_open.png', "__V.camCar([4.2,1.6,2.8],[0.8,0.6,0.2])")
        await E("(() => { const g=__game, v=g.vehicle; v.setDoor(false); __V.step(1); g.enterVehicle(v); __V.step(0.6); g.setInterior(true); return true; })()")
        await shot('v5_cockpit.png', "(() => { const g=__game, v=g.vehicle; g.skipRender=true; g.frame(1/30); v.physics.steerAngle=0.3; v.sync(0,0); g.skipRender=false; g.renderFrame(0.016); g.skipRender=true; return true; })()")
        await E("(() => { const g=__game; g.setInterior(false); g.exitVehicle(true); g.minutes=22*60; __V.step(4); g.vehicle.lightsMode='on'; __V.step(0.5); return true; })()")
        await shot('v6_front_night_lights.png', "__V.camCar([-3.4,1.3,6.0],[0,0.5,0.5])")
        await shot('v7_rear_night_brake.png', "__V.camCar([2.8,1.2,-5.6],[0,0.6,0], () => { const v=__game.vehicle; v.physics.braking=true; v.signal='hazard'; __V.blinkOn(); v.sync(1,0); })")
        await E("(() => { const g=__game, s=__store.getState(), v=s.vehicles[0]; g.minutes=11*60; g.vehicle.signal='none'; __store.setState({vehicles: s.vehicles.map(x=>x.uid===v.uid?{...x, color:'#1f4f8a', wheels:3, tint:2}:x)}); __V.step(3); return true; })()")
        res['tuned'] = await E("(() => { const v=__game.vehicle, G=v.glb; return {paint:'#'+G.paint[0].color.getHexString(), rims:[...new Set(G.wheels.flatMap(w=>{ const r=[]; w.spin.traverse(o=>{ if(o.isMesh && /^rim/i.test(o.material.name)) r.push('#'+o.material.color.getHexString()); }); return r; }))]}; })()")
        print('tuned', res['tuned'], flush=True)
        await shot('v8_tuned_blue_gold_rims.png', "__V.camCar([-3.6,1.3,3.4],[0,0.5,0])")
        res['page_errors'] = errs; print('page errors', errs[:5])
        json.dump(res, open(OUT+'vehicle_test.json','w'), indent=1)
        await b.close()
asyncio.run(main())
