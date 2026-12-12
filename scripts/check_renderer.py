"""Browser regression tests for both renderers. Start npm run dev first."""
import argparse
from shutil import which

from playwright.sync_api import sync_playwright


def inspect(page, origin, quality):
    # Run the real ES modules from Vite. Starting midway along a line in a
    # tunnel must work without an earlier frame on a sunlit platform.
    page.route(origin + "/render-check", lambda r: r.fulfill(
        content_type="text/html",
        body='<!doctype html><style>body{margin:0}</style>'
             '<canvas style="width:100vw;height:100vh"></canvas>',
    ))
    page.goto(origin + "/render-check")
    return page.evaluate("""async quality => {
      const {demoTrain,prepare,unzip}=await import('/src/network.js')
      const {Operation}=await import('/src/operation.js')
      const {View}=await import('/src/scene/renderer.js')
      const {connectInfrastructure}=await import('/src/infrastructure.js')
      const {switches, switchPoint, panelZ}=await import('/src/cab.js')
      const data=prepare({...await unzip('/network.gz'),survey:await unzip('/survey.gz')},await unzip('/railway.gz'))
      data.corridors=await unzip('/corridors.gz')
      connectInfrastructure(data)
      const p=data.byLine['7'].find(p=>p.direction==='N'&&p.stops.includes('723'))
      const index=p.stops.indexOf('723')
      const at=1797038783
      const s=new Operation({mode:'drive',train:demoTrain(p,index,at),at})
      s.reset(index)
      s.i+=1
      s.d+=960
      s.door=s.dwell=0
      s.open=s.served=false
      s.speed=14
      const canvas=document.querySelector('canvas')
      const v=new View(canvas,s,data,quality)
      const gl=v.renderer.getContext()
      function draw(){
        v.dirty=true
        v.update(.001)
        const {width,height}=canvas
        const pixels=new Uint8Array(width*height*4)
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        const err=gl.getError()
        if(err)throw Error('WebGL error '+err)
        let sum=0,light=0
        for(let i=0;i<pixels.length;i+=4){
          const brightness=(pixels[i]+pixels[i+1]*2+pixels[i+2])/4
          sum+=brightness
          if(brightness>115)light++
        }
        return {mean:sum/(width*height),fraction:light/(width*height)}
      }
      draw()
      await v.people.ready
      if(v.people.rigs.length!==8)throw Error('Missing commuter meshes')
      await Promise.all([...v.images.values()].filter(t=>t.image instanceof HTMLImageElement).map(t=>t.image.decode()))
      const tunnel=draw()
      s.reset(index)
      s.camera='Cab'
      v.headY=-.59
      v.focus=.75
      const station=draw()
      const [x,y,z,yaw,pitch]=v.pose
      const m=Math.tan(v.camera.fov*Math.PI/360)
      for(let i=0;i<switches.length;i++){
        const dx=switchPoint(i)-x, dy=2.233-y, dz=panelZ-z
        const h=dx*Math.cos(yaw)+dz*Math.sin(yaw)
        const f=dx*Math.sin(yaw)-dz*Math.cos(yaw)
        const up=dy*Math.cos(pitch)-f*Math.sin(pitch)
        const distance=dy*Math.sin(pitch)+f*Math.cos(pitch)
        const px=canvas.clientWidth*.5*(1+h/(distance*v.camera.aspect*m))
        const py=canvas.clientHeight*.5*(1-up/(distance*m))
        if(v.hit(px,py)!==switches[i][0])throw Error('Switch hit test failed for '+i)
      }
      const w=s.walker
      if(!w.placeOutside(true))throw Error('Cannot stand on platform')
      const platform=draw()
      if(!v.people.floor.geometry.instanceCount)throw Error('No waiting passengers')
      s.crowds='off'
      draw()
      if(v.people.meshes.some(m=>m.visible))throw Error('Cannot turn off commuters')
      s.crowds='auto'
      const pl=w.platform
      w.x=pl.side*(pl.edge+1.02)
      for(w.z=5;w.z<148;w.z+=.25)if(w.besideBench)break
      const [place]=w.benchNear()
      w.z=s.d-4*place.bay+.859
      w.face(pl.side*Math.PI*.5,Math.atan2(1.602-w.eyeHeight,1.718))
      const bench=draw()
      if(v.hit(canvas.clientWidth*.5,canvas.clientHeight*.5)!=='seat')
        throw Error('The platform bench is not clickable')
      if(!w.seat(v.seatTarget)||!w.sitting)throw Error('Could not take a seat')
      if(!s.letGo())throw Error('Cannot release the train')
      const position=w.localZ
      s.advance(13)
      if(Math.abs(w.localZ-position)>.001)throw Error('The seat moved with the train')
      const departing=draw()
      v.dispose()
      return {tunnel,station,platform,bench,departing}
    }""", quality)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", default="http://127.0.0.1:5173")
    parser.add_argument("--quality", choices=["fine", "fast", "both"], default="both")
    args = parser.parse_args()
    with sync_playwright() as api:
        browser = api.chromium.launch(
            executable_path=which("chromium"),
            args=["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
        )
        for quality in (["fast", "fine"] if args.quality == "both" else [args.quality]):
            page = browser.new_page(viewport={"width": 640, "height": 396})
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.on("console", lambda msg: errors.append(msg.text)
                    if msg.type == "error" or "GL_INVALID" in msg.text else None)
            result = inspect(page, args.origin.rstrip("/"), quality)
            page.close()
            print(quality, result, flush=True)
            if errors:
                raise RuntimeError(errors[:3])
            for name, image in result.items():
                if image["mean"] < 25 or image["fraction"] < .005:
                    raise RuntimeError(f"Missing bright details in {name}")
        browser.close()
