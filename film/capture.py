"""Capture the real browser UI against an archived feed at an exact frame clock.

Run Vite locally. The diagnostic handles live in Playwright response overrides
and are absent from every shipping build.
"""

from common import *
import json, sys, math, re
from playwright.sync_api import sync_playwright

TAKE = "pass5"
T0 = 1797032023
ID = "110950_7..N"
W, H = 1280, 720
DPR = 1.5


def intercept(page, url, mods):
    def onroute(r):
        res = r.fetch()
        s = res.text()
        for a, b in mods:
            if a not in s:
                raise ValueError(f"Missing breakpoint {a!r} in {url}")
            s = s.replace(a, b, 1)
        r.fulfill(response=res, body=s)

    page.route("**/" + url + "*", onroute)


def load_feed(page):
    def feed(route):
        name = route.request.url.split("/")[-1].split("?")[0]
        route.fulfill(
            status=200,
            content_type="application/x-protobuf",
            body=(movie / TAKE / (name + ".pb")).read_bytes(),
        )

    page.route(host + "/api/feed/*", feed)
    page.add_init_script("window.clock=" + str(T0 * 1000) + ";Date.now=()=>window.clock")
    intercept(page, "src/map.js", [("this.el = el", "this.el = el;window.subway=this")])


def scene(browser):
    page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=DPR)
    page.set_default_timeout(48000)
    page.on("pageerror", lambda e: print("Page", str(e), flush=True))
    page.on("console", lambda m: print(m.text, flush=True) if m.type == "error" else None)
    load_feed(page)
    return page


def pick(page):
    page.goto(host)
    page.wait_for_function("window.subway?.opts?.trains?.filter(t=>t.live).length===452")
    page.locator("input[aria-label=Search]").fill(ID.split("_")[0])
    page.locator("button.row").filter(has_text=ID.split("_")[0]).filter(has_text="Flushing").first.click()
    page.locator(".card .actions").wait_for()
    page.evaluate("""async()=>{
  await document.fonts.ready
  await (await import('/src/map.js')).loadCity()
  await Promise.all([...document.images].map(i=>i.decode()))
 }""")
    print("map train", page.evaluate("subway.opts.train.id"), flush=True)
    page.wait_for_function("subway.opts.train.id==='110950_7..N'", timeout=5000)
    print("selected", page.locator(".card").inner_text().replace("\n", " "), flush=True)


def prep_map(page):
    pick(page)
    page.add_style_tag(
        content="""
  *{transition:none!important;animation:none!important}
  main {height:100dvh !important;position:fixed!important;inset:0!important}
  main .map{z-index:-1}
  .left,.tools {top:calc(var(--head) + 24px)!important}
  .card {max-height:524px !important}
  .actions button {transition:none!important}
  .actions button.filmHover {background:#fff;color:#101419}
  .left, .tools, .filterScroll, header, .scale {will-change:transform}
 """
    )
    page.wait_for_function("window.subway?.h===innerHeight")
    page.evaluate("""() => {
   const m=subway,t=m.opts.train
   cancelAnimationFrame(m.frame)
   window.markers=[]
   const head=document.querySelector('header'),left=document.querySelector('.left'),
     tools=document.querySelector('.tools'),bottom=document.querySelector('.filterScroll'),
     scale=document.querySelector('.scale')
   const button=document.querySelector('.actions button:nth-child(2)')
   window.walkButton=button
   const curve=(q)=>{q=Math.max(0,Math.min(1,q));return q*q*q*(q*(q*6-15)+10)}
   const enter=(t)=>1-Math.pow(1-Math.max(0,Math.min(1,t)),4)
   const T=window.clock
   const y0=head.clientHeight+1
   window.mapFrame=(frame)=>{
    const q=(frame+.5)/24
    const dt=q-7.5
    const f=1-Math.exp(-dt*1.536)
    window.clock=T+1000*(dt<3.5?((1-(1-dt/3.5)**1.76)*23.5):23.5+(dt-3.5))
    const p=m.position(t)
    const hpan=curve((dt-.32)/2.44)
    const hw=curve((dt-2.82)/.88)
    const camX=m.w*.5+178*hpan-57*hw
    const camY=m.h*.5-18*hpan+46*hw
    const k=.1452*Math.exp(3.117*(1-f)-.081*curve((dt-1.25)/1.78))
    m.view={x:p[0]-(camX-m.w*.5)/k,y:p[1]-(camY-m.h*.5)/k,k}
    const top=enter((dt-3.22)/.56), edge=enter((dt-3.312)/.671), foot=enter((dt-3.34)/.593)
    head.style.transform='translateY('+((top-1)*109)+'%)'
    bottom.style.transform='translateY('+((1-foot)*182)+'%)'
    tools.style.transform='translateX('+((1-foot)*170)+'%)'
    left.style.transform='translateX('+((edge-1)*121)+'%)'
    scale.style.opacity=top
    button.classList.toggle('filmHover',dt>5.614)
    button.style.transform='scale('+(1.-.064*Math.exp(-((dt-6.198)**2)/.0038))+')'
    m.drawBase();m.drawTraffic()
    const r=button.getBoundingClientRect()
    return [camX*1.5,camY*1.5,(r.x+r.width*.65)*1.5,(r.y+r.height*.55)*1.5]
   }
 }""")


def capture_map(browser, preview=False):
    page = scene(browser)
    prep_map(page)
    coords = {}
    for n in range(180, 336):
        if preview and n not in [180, 193, 216, 243, 258, 276, 298, 318, 330, 335]:
            continue
        coords[n] = page.evaluate("n=>mapFrame(n)", n)
        out = movie / "map" / f"{n:04}.png"
        if not preview and out.is_file():
            continue
        page.screenshot(path=(movie / "check" / f"map_{n:04}.png" if preview else out))
        if n % 12 == 0 or preview:
            print("map", n, [round(x) for x in coords[n]], flush=True)
    (movie / "map" / ("preview.json" if preview else "take.json")).write_text(json.dumps(coords))
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        b = chromium(pw)
        capture_map(b, "preview" in sys.argv)
        b.close()
