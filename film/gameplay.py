"""First-person footage, recorded at fixed simulation ticks in Chromium."""

from capture import *
import time

FINE = not "--draft" in sys.argv
SCOUT = "--scout" in sys.argv
folder = movie / ("scout" if SCOUT else "play")
folder.mkdir(exist_ok=True)
WALK = range(576, 660)
DRIVE = range(684, 768)
picks = {576, 595, 618, 645, 659, 684, 707, 732, 755, 767}


def load_car(browser):
    page = scene(browser)
    if not FINE:
        page.set_viewport_size({"width": 1060, "height": 600})
    intercept(
        page,
        "src/Ride.jsx",
        [
            (
                "view.current = new View(canvas.current, s, data, session.quality);",
                'window.stage=view.current=new View(canvas.current,s,data,"'
                + ("fine" if FINE else "fast")
                + '"); window.paintHUD=repaint;',
            ),
            ("raf = requestAnimationFrame(tick);", ""),
            ("raf = requestAnimationFrame(tick);", ""),
        ],
    )
    pick(page)
    page.locator(".actions button:nth-child(2)").click()
    page.wait_for_function("window.stage?.sim?.walker")
    page.add_style_tag(content="*{transition:none!important;animation:none!important}")
    print(
        "setup",
        page.evaluate(
            """async (at)=>{
   const v=stage,s=v.sim,w=s.walker
   const index=s.p.stops.indexOf('723')
   if(index<0)throw Error('Group is not at the Flushing Line')
   window.preparePassenger=()=>{
     s.reset(index)
     s.mode='ride';s.camera='Passenger';s.door=0;s.open=false;s.hold=false;s.served=false;s.i=index+1
     s.d=s.p.dist[index]+8.424;s.speed=4.215;s.applied=.96;s.clock+=4.34
     w.placeInside();w.x=.36;w.z=11.94;w.face(-.768,-.251)
     v.elapsed=4.34
   }
   window.prepareDriver=()=>{
     if(s.mode!=='drive')s.switchMode()
     s.camera='Cab';s.open=false;s.hold=false;s.served=false;s.door=0;s.i=index+1
     s.d=s.p.dist[index]+at;s.speed=9.44;s.applied=.83;s.power=4
     s.clock=s.train.times[index*2]+35
     v.center();v.lastView='Cab';v.elapsed=36.073
   }
   window.stepTo=(k)=>{
     const t=(k<660?k-576:k-684)/24
     const smooth=(x)=>{x=Math.max(0,Math.min(x,1));return x*x*x*(10+x*(6*x-15))}
     if(k<660){
       if(k===576)preparePassenger()
       const f=smooth((t+.137)/1.591)
       w.face(-.768+.777*f-.044*smooth((t-1.76)/1.64),-.251+.169*f+.028*smooth((t-1.61)/1.81))
       if(t>=1.165&&t<3.286)w.keys.add('KeyW')
       else w.keys.clear()
     }else{
       if(k===684)prepareDriver()
       if(k===696)s.notch(5)
       v.headY=-.191+.237*smooth((t+.34)/2.301)
       v.headX=.061-.09*smooth((t+.276)/1.81)+.043*smooth((t-1.32)/2.53)
     }
     s.advance(1/24);v.elapsed+=1/24
     window.clock+=1000/24
   }
   window.renderFrame=async()=>{
     v.dirty=true
     v.update(0)
     paintHUD()
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     return [s.camera,s.p.stops[s.i],s.speed.toFixed(2),s.section?.kind,w.x.toFixed(2),w.z.toFixed(2)]
   }
   window.prime=async()=>{
     await renderFrame()
     for(let i=0;i<60;i++){
       if([...v.images.values()].every(x=>!!x.image))break
       await new Promise(r=>setTimeout(r,70))
     }
     await document.fonts.ready
   }
   preparePassenger()
   return [s.train.id,index,s.p.dist[index],s.p.dist[index+1],v.low,v.renderer.getPixelRatio()]
 }""",
            float(os.getenv("CABIN", "798.4")),
        ),
        flush=True,
    )
    return page


def take():
    with sync_playwright() as pw:
        browser = chromium(pw)
        page = load_car(browser)
        for part in [WALK, DRIVE]:
            if "--walk" in sys.argv and part == DRIVE:
                continue
            if "--drive" in sys.argv and part == WALK:
                continue
            if part == DRIVE:
                page.locator(".walkActions .illuminated").filter(has_text="Drive").first.evaluate(
                    "(el)=>el.click()"
                )
                page.locator(".drive").wait_for()
            for k in part:
                start = time.time()
                page.evaluate("(k)=>window.stepTo(k)", k)
                if k == part.start:
                    page.evaluate("prime()")
                if k == 576:
                    r = (
                        page.locator(".walkActions .illuminated")
                        .filter(has_text="Drive")
                        .first.bounding_box()
                    )
                    (folder / "button.json").write_text(
                        json.dumps(
                            [(r["x"] + 0.43 * r["width"]) * DPR, (r["y"] + 0.39 * r["height"]) * DPR]
                        )
                    )
                file = folder / f"{k:04}.png"
                if (SCOUT and k not in picks) or (not SCOUT and file.exists()):
                    continue
                if (
                    k >= 652
                    and k < 660
                    and (k == 652 or SCOUT or not (folder / f"{k - 1:04}.png").exists())
                ):
                    page.locator(".walkActions .illuminated").filter(has_text="Drive").first.hover()
                status = page.evaluate("renderFrame()")
                if k == part.start:
                    print("hud:", page.locator("body").inner_text().replace("\n", " ")[:209], flush=True)
                temp = file.with_suffix(".tmp.png")
                page.screenshot(path=temp, timeout=90000)
                temp.replace(file)
                print(f"#{k:04}", status, f"{time.time() - start:.2f} s", flush=True)
        browser.close()


if __name__ == "__main__":
    take()
