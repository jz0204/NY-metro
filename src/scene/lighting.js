import { occlusionShader } from './occlusion'
import { reliefShader } from './relief'
import { windows } from '../sky'
import * as T from 'three'

// Lighting is evaluated in metres in the local rail frame, independent of
// route orientation. The skylight and sun follow the world, not the train.
export const shading = `
  ${windows}
  uniform vec3 skyMix;
  uniform float switchState[8];
  varying vec3 coord, n, viewDir, tint;
  flat varying vec3 properties;
  varying vec2 texUV;
  varying vec2 across;
  uniform float distanceAlong,daylight,platform,time,doorSide;
  uniform vec4 visitors[2];
  uniform float halfWidth,platformSide,platformEdge,platformWidth,sunlight,carLength,doorPitch;
  uniform vec3 upholstery;
  uniform vec3 sunAxis;
  uniform vec2 oppositeLamps;
  uniform sampler2D image;
  uniform float mirrorSide,interiorGlass,door,trainPresent;
  uniform float newCabin,doorOpen;
  #ifdef GLASS
    uniform sampler2D leftGlass,rightGlass;
  #endif
  #ifndef LOW_POWER
    uniform vec2 filmSize;
    uniform vec3 shell;
    uniform sampler2D exterior;
    bool onShell(float group,vec3 normal){
      if(shell.x<3.5||group!=shell.x)return false;
      if(shell.z<1.5) return abs(coord.x-shell.y)<.172&&abs(normal.x)>.71;
      float at=coord.z;
      if(group>4.5){
        vec4 v=visitors[int(group)-5];
        at=(at-distanceAlong+v.x)*v.z;
      }
      return abs(at-shell.y)<.493&&abs(normal.z)>.71;
    }
    vec3 stationProbe(vec3 normal,float blur){
      vec2 uv=gl_FragCoord.xy/filmSize;
      uv.x=1.-uv.x;
      uv+=vec2(shell.z>1.5?normal.x:-normal.z,normal.y)*(.041+.014*blur);
      return min(vec3(3.),textureLod(exterior,uv,blur).rgb);
    }
  #endif
  ${occlusionShader}
  ${reliefShader}
  float saturated(float x){return clamp(x,0.,1.);}
  float sq(float x){return x*x;}
  float band(float x,float w){return 1.-smoothstep(0.,w,abs(x));}
  float lineLight(vec3 N,vec3 p,float x,float y){
    vec2 d=vec2(x-p.x,y-p.y);
    float r2=.83+dot(d,d);
    float lambert=saturated(dot(N.xy,d)*inversesqrt(r2));
    return (2.74/(1.17+.39*r2))*(.12+.88*lambert);
  }
  float stripReflection(vec3 p,vec3 r,float x,float y,float width){
    vec2 d=vec2(x-p.x,y-p.y);
    vec2 dir=normalize(r.xy+.0001);
    float sep=abs(dir.x*d.y-dir.y*d.x);
    return band(sep,.085+length(d)*width)*saturated(4.*dot(d,dir));
  }
  // Intersect a reflected ray with the car around it, so handrails
  // catch the ceiling diffusers and steel frames at the right angle.
  vec3 interiorProbe(vec3 p,vec3 ray,float station,float outdoor){
    vec3 direction=ray+vec3(.000001);
    p.z=mod(p.z,carLength);
    vec3 plane=mix(vec3(.102-halfWidth,1.178,.295),vec3(halfWidth-.102,3.16,carLength-.284),step(vec3(0.),direction));
    vec3 d=(plane-p)/direction;
    float t=max(.0,min(d.x,min(d.y,d.z)));
    vec3 hit=p+ray*t;
    float u=abs(hit.x);
    float lamps=band(u-halfWidth+.487,.155);
    float split=abs(mod(hit.z,carLength/8.)-carLength/16.);
    float pitch=abs(mod(hit.z-2.32+doorPitch*.5,doorPitch)-doorPitch*.5);
    float frame=abs(mod(hit.z+.62,1.96)-.98);
    vec3 result=vec3(.1,.112,.123);
    if(t==d.y){
      if(ray.y<0.) return vec3(.019,.025,.037)+.054*band(u-.35,.23);
      float housing=.16+.14*band(u,.352)+.086*band(u-(halfWidth-.4),.32);
      float lamp=(2.51+.53*band(split,.87))*lamps;
      return vec3(.91,.94,1.)*housing+vec3(1.,.963,.83)*lamp;
    }
    if(t==d.x){
      if(hit.y<2.026)result=mix(vec3(.087),upholstery,smoothstep(1.54,1.7,hit.y));
      else if(hit.y<2.816){
        result=mix(vec3(.011,.016,.021),vec3(.23,.247,.271),station+.6*outdoor);
        result=mix(result,vec3(.039,.046,.06),.92*band(frame,.154));
      }else result=vec3(.28,.278,.232)*(.69+.43*band(frame,.391));
      result*=1.-.78*band(pitch,.126);
      result+=vec3(.34,.41,.49)*band(abs(pitch-.66),.056);
    }else result*=1.-.83*band(u,.314);
    return result;
  }
  vec3 bump(vec3 normal,float height){
    vec3 dx=dFdx(coord),dy=dFdy(coord);
    vec3 rx=cross(dy,normal),ry=cross(normal,dx);
    float det=dot(dx,rx);
    vec3 slope=rx*dFdx(height)+ry*dFdy(height);
    return normalize(max(abs(det),.0000001)*normal-sign(det)*slope);
  }
  float headlight(vec3 p){
    float s=-p.z;
    float w=halfWidth*.5+.18;
    float r=.39+.232*max(s,0.);
    return smoothstep(-.43,.38,s)*exp2(-.043*max(s,0.)-(sq(abs(p.x)-w)+sq(p.y-1.56))/sq(r));
  }
  void main(){
    if(mirrorSide!=0.&&mirrorSide*coord.x>halfWidth-.123)discard;
    vec3 N=normalize(n),V=normalize(viewDir);
    float D=length(viewDir);
    vec3 base=tint;
    vec3 paint=vec3(1.);
    #if defined(PAINT)||defined(GLASS)
      #ifdef FOLIAGE
        vec4 leaf=texture2D(image,texUV);
        if(leaf.a<.386)discard;
        paint=leaf.rgb*1.667;
      #else
        paint=texture2D(image,texUV).rgb;
      #endif
      #ifdef CERAMIC
        // The glaze stays pale with darker recessed mortar. Vary the grime
        // across the length of the wall independently of the repeating tiles.
        vec2 at=vec2(coord.z-distanceAlong,coord.y);
        float grime=.77+.11*sin(at.x*1.13)+.12*sin(at.x*.36+at.y*1.26);
        float dirt=1.-smoothstep(1.05,2.07,coord.y);
        paint=mix(paint,vec3(.925,.941,.944),.32*smoothstep(.18,.63,paint.r));
        paint*=1.-.083*grime-dirt*(.15+.25*grime);
      #endif
      base*=paint;
    #endif
    float grain=dot(paint,vec3(.299,.587,.114));
    #ifdef BUMP
      N=bump(N,BUMP*grain*(1.-smoothstep(9.,22.,D)));
    #endif
    float wear=0.;
    #ifdef SCANNED
      wear=finishScan(N,base,D);
    #endif
    float x=coord.x,y=coord.y,z=coord.z;
    float metal=properties.x,glow=properties.y,g=properties.z;
    #ifdef CERAMIC
      metal*=smoothstep(.225,.71,grain);
    #endif
    float station=step(.5,g), outdoor=step(1.5,g);
    bool car=g>2.5, inside=g==3.;
    if(car){station=platform;outdoor=daylight;}
    float lampZ=z-distanceAlong;
    float offset=abs(mod(lampZ+8.,16.)-8.);
    float pool=exp2(-.237*offset*offset);
    float seam=abs(mod(lampZ+2.,4.)-2.);
    float stripe=1.-.19*band(seam-1.98,.43);
    float hemi=.49+.51*N.y;
    float beam=headlight(coord)*trainPresent*(.19+.81*switchState[1]);
    for(int i=0;i<2;i++){
      vec4 v=visitors[i];
      if(v.z!=0.)beam+=headlight(vec3((x-v.y)*v.z,y,(z-distanceAlong+v.x)*v.z));
    }
    float lightX=(platformEdge+.731)*platformSide;
    float lightFar=lightX+(platformWidth-1.54)*platformSide;
    vec3 R=reflect(-V,N);
    float facing=clamp(dot(V,N),0.,1.);
    float f=1.-facing;
    float fres=f*f*f;
    vec3 cold=vec3(.61,.83,1.),warm=vec3(1.,.733,.447);
    float stationStrip=stripReflection(coord,R,lightX,4.19,.065)+.71*stripReflection(coord,R,lightFar,4.16,.07);
    vec3 sun=vec3(dot(across,sunAxis.xz),sunAxis.y,dot(vec2(-across.y,across.x),sunAxis.xz));
    #ifdef GLASS
      float mu=abs(dot(V,N));
      float reflected=stationStrip*station+stripReflection(coord,R,2.87,3.18,.13)*pool*(1.-station);
      float glare=band(R.y-.19,.064)*.23+band(R.y-.426,.13)*.14;
      float lamp=band(R.y+.15,.069)*.18;
      vec3 env=mix(cold*(.053+(.08+glare*1.29+lamp)*(.13+.87*station)+.37*reflected),
                   vec3(.17,.289,.42)+warm*.24*sunlight+glare*cold,outdoor);
      env+=grain*.061;
      float alpha=clamp(.111+metal*.59+.43*pow(1.-mu,4.)+.11*reflected,.1,.81);
      if(interiorGlass>.5&&g==4.&&abs(N.x)>.8){
        float amount=mix(.288,.102,max(station,outdoor))+.256*pow(1.-mu,3.);
        #ifdef LOW_POWER
          vec3 interior=interiorProbe(coord,R,station,outdoor);
        #else
          vec2 uv=gl_FragCoord.xy/filmSize;
          uv.x=1.-uv.x;
          vec3 interior=x>0.?texture2D(rightGlass,uv).rgb:texture2D(leftGlass,uv).rgb;
        #endif
        env=env*.156+.047*grain+interior*vec3(.819,.966,.987);
        alpha=clamp(amount,.092,.46);
      }
      #ifndef LOW_POWER
        if(onShell(g,N)){
          vec3 stationImage=stationProbe(N,.11+grain*.69);
          env=mix(env,stationImage*vec3(.78,.951,1.06),.84)+vec3(.011,.021,.038);
          if(abs(N.z)>.71){
            // The dark windscreen backing keeps front route displays
            // legible even where they face the bright end of a station.
            env*=.61;
            alpha=clamp(.148+.33*fres+.041*grain,.14,.59);
          }else alpha=clamp(.218+.409*fres+.061*grain,.16,.68);
        }
      #endif
      gl_FragColor=vec4(env,alpha);
      return;
    #elif defined(HALO)
      float radial=min(1.,length(texUV-.5)*2.);
      float amount=exp2(-14.*radial*radial)*(1.-radial);
      if(g==4.)amount*=.25+.75*switchState[1];
      gl_FragColor=vec4(tint*amount*exp2(-.034*D)*(car?1.37:.36),.69);
      return;
    #endif
    float visibility=1.,mode=0.;
    #ifndef LOW_POWER
      visibility=castVisibility();
      mode=lightConfig.w;
    #endif
    base*=base;
    vec3 lighting;
    float spec=0.;
    vec3 reflectedCar=vec3(0.);
    if(inside){
      float sideShade=1.-smoothstep(.49,halfWidth,abs(x));
      float roofShade=1.-smoothstep(3.12,3.37,y);
      float strip=halfWidth-.487;
      lighting=vec3(.92,1.,1.025)*(.28+.51*hemi+.135*sideShade+.076*roofShade);
      lighting+=vec3(1.,.96,.94)*(.097+.22*band(abs(x)-strip,.49));
      float along=mod(z,carLength);
      float toDoor=abs(mod(along-2.32+doorPitch*.5,doorPitch)-doorPitch*.5);
      float seatRow=smoothstep(.62,.82,toDoor)*smoothstep(1.35,1.53,along);
      float seatShade=seatRow*smoothstep(halfWidth-.92,halfWidth-.51,abs(x));
      float sideLight=(1.-seatRow)*smoothstep(halfWidth-.62,halfWidth-.12,abs(x));
      lighting*=.37+.63*smoothstep(1.15,1.83,y);
      lighting*=.925+.075*cos(6.283185*8.*(along/carLength-.0625));
      lighting*=1.-.63*seatShade*(1.-smoothstep(1.14,1.55,y));
      lighting+=sideLight*vec3(.072,.112,.13)*station;
      if(newCabin>.5 && x*doorSide>0. && door>.01){
        float pool=band(toDoor-.692,.36)*band(abs(x)-halfWidth+.169,.69);
        float spill=band(y-2.388,1.027)+.48*band(y-3.022,.211);
        lighting+=mix(vec3(.84,.063,.019),vec3(.011,.766,.241),doorOpen)*pool*spill;
      }
      lighting*=1.-.32*band(abs(x)-halfWidth+.132,.15)*band(y-2.13,.23);
      lighting*=1.-.28*band(abs(x)-halfWidth+.14,.22)*band(y-3.15,.25);
      lighting*=1.-.29*band(along-carLength+.36,.59)-.22*band(along-1.53,.46);
      if(along>1.56&&y<1.202)lighting*=1.-.47*band(x,.22)*band(toDoor,.22);

      if(z<1.545){
        lighting*=.39+.33*station;
        lighting+=vec3(1.,.799,.481)*lineLight(N,coord,.79,3.13)*switchState[2];
      }else lighting*=mix(.07+.124*station+.33*outdoor,1.,switchState[4]);
      float bars=stripReflection(coord,R,strip,3.16,.074)+stripReflection(coord,R,-strip,3.16,.074);
      spec=.51*bars+.17*band(R.y-.14,.051)+.15*band(R.y-.38,.24)+.19*fres;
      if(y<1.205)spec+=band(abs(x)-.4,.41)*(.119+.034*bars);
      if(glow<-.5&&glow>-1.5){
        // Satin plastic, the highlight from both light strips and wear
        // along the front radius and the shallow moulded seat joints.
        lighting*=1.05-.37*band(abs(x)-halfWidth+.229,.18)*band(y-1.69,.195);
        lighting*=1.-.27*band(y-1.632,.055)*smoothstep(halfWidth-.503,halfWidth-.242,abs(x));
        lighting*=1.-.19*band(abs(texUV.x-.5)-.5,.029);
        spec=.58*bars+.067*band(R.y-.37,.29)+.315*fres+.13*band(y-1.64,.027)*saturated(2.1*N.y);
      }
      if(metal>.67&&glow==0.){
        float coat=smoothstep(.67,1.081,metal);
        reflectedCar=interiorProbe(coord,R,station,outdoor)*coat*(.69+.26*fres);
        spec=(1.-.78*coat)*spec+.066*band(R.y+.185,.126);
        lighting*=1.-.902*coat;
      }
      if(outdoor>.01){
        float shadow=1.-smoothstep(.02,.18,abs(mod(z+sun.z*1.6+1.1,2.16)-1.08)-.19);
        lighting+=vec3(1.,.62,.36)*outdoor*sunlight*band(y-1.68,.65)*(.43-.39*shadow);
      }
    }else{
      float tunnelN=saturated(dot(N,normalize(vec3(2.86-x,3.14-y,offset))));
      vec3 tube=vec3(.017,.029,.048)*(.44+.52*hemi)+
        vec3(.58,.87,1.)*(.056+.93*tunnelN)*pool/(.82+.097*(sq(x-2.84)+sq(y-3.15)));
      tube+=vec3(1.,.37,.092)*.27*pool*saturated(-N.x+.38)/(1.+sq(x+1.95)*.15);
      vec3 stopLight=vec3(.142,.166,.176)*(.72+.48*hemi)+
        vec3(.91,.99,1.)*stripe*(
        lineLight(N,coord,lightX,4.19)+
        .7*lineLight(N,coord,lightFar,4.19)+
        .61*lineLight(N,coord,-platformSide*3.2,4.42));
      if(y>4.81 || (y<.02 && abs(x)>halfWidth+1.))stopLight=max(stopLight,vec3(.74,.78,.8)*(.49+.5*hemi));
      if(oppositeLamps.x!=0. && station>.01){
        float fill=lineLight(N,coord,oppositeLamps.x,4.18)+lineLight(N,coord,oppositeLamps.y,4.18);
        stopLight+=vec3(.74,.837,.88)*stripe*fill;
      }
      if(car){
        stopLight+=vec3(.105,.13,.17)*(.79+.21*cos(lampZ*1.57));
        tube+=vec3(.024,.032,.05);
      }
      lighting=mix(tube,stopLight,station);
      lighting+=beam*(.35+.74*saturated(dot(N,normalize(vec3(sign(x)-x,1.56-y,-z)))))*vec3(3.4,2.63,1.66);
      if(!car&&station>.5){
        float col=1.-.64*band(x-(platformEdge+2.12)*platformSide,.692)*band(seam,1.)*band(y-1.05,.59);
        lighting*=col*(.71+.29*smoothstep(1.16,2.225,y))*(1.-.25*band(x-(platformEdge+platformWidth-.115)*platformSide,.99));
      }
      if(y<1.065 && car)lighting*=.52;
      if(y<.1)lighting*=.69;
      if(!car && y<1.15)lighting*=1.-.84*trainPresent*band(x,1.94)*smoothstep(-2.,1.,z);
      float reach=.19+.67*station+pool*.52;
      float stripes=.22*band(R.y-.201,.057)+.31*band(R.y-.47,.141)+.13*band(R.y+.171,.087);
      float env=.051+.045*cos(R.y*23.)+.026*sin(R.y*53.);
      spec=((.11+.61*station)*stationStrip+stripes+env+.26*fres)*reach+.69*beam;
      if(outdoor>.01){
        float direct=saturated(dot(N,sun));
        float shade=mode==1.?.046+.954*visibility:1.;
        if(station>.5&&mode!=1.){
          float u=x*platformSide+(5.-y)*sun.x*platformSide/max(.14,sun.y);
          float shadow=smoothstep(platformEdge-.815,platformEdge-.015,u)*(1.-smoothstep(platformEdge+platformWidth-.115,platformEdge+platformWidth+.685,u));
          shade*=1.-.81*shadow;
        }
        if(mode!=1.&&!car && y<1.1 && z>-.15)shade*=1.-.87*band(x+sun.x*(3.4-y),2.47);
        vec3 ambient=vec3(.288,.413,.629)*(.66+.64*hemi)+vec3(.124,.093,.069)*(1.-hemi);
        vec3 night=vec3(.016,.022,.046)*(.38+hemi)+vec3(.068,.041,.025)*(1.-hemi);
        vec3 streetGlow=vec3(.124,.052,.023)*exp(-.276*abs(y+6.4))*(.62+.28*cos(x*.15+z*.24));
        ambient=mix(night+streetGlow,ambient,skyMix.x);
        vec3 directColor=mix(vec3(1.62,1.506,1.244),vec3(2.598,1.27,.524),skyMix.y);
        float lamp=car?station:.19+.81*max(band(x-lightX,6.),band(x-lightFar,6.));
        lighting=mix(lighting,ambient+sunlight*directColor*direct*shade+lamp*stopLight*(.19+.57*skyMix.z),outdoor);
        if(!car) lighting+=beam*(.39+.65*max(0.,N.y))*vec3(2.86,2.03,1.284)*skyMix.z;
        spec*=.2+.8*skyMix.x;
        float facing=max(0.,dot(R,sun));
        spec+=outdoor*(.095+.18*fres)*(.17+.83*skyMix.x)*smoothstep(-.16,.26,R.y);
        spec+=outdoor*sunlight*(4.48*pow(facing,208.)+.31*pow(facing,18.));
      }
    }
    if(outdoor>.01&& !car && y<.14 && abs(x)<2.4){
      lighting*=1.-.81*band(x,2.55)*smoothstep(-2.8,.3,z);
      spec*=1.-.77*band(x,2.55)*smoothstep(-2.,1.,z);
    }
    if(mode==1.){
      if(inside){
        float exposure=visibility*sunlight*max(0.,dot(sun,N));
        lighting+=vec3(1.53,1.27,.89)*exposure;
        spec+=.16*exposure;
      } else if(outdoor>.01){
        spec*=.48+.52*visibility;
        lighting*=.85+.15*visibility;
      }
    }else if(mode==2.&&inside){
      float contact=1.-smoothstep(1.64,2.67,y);
      lighting*=1.-(.24+.39*contact)*(1.-visibility);
      spec*=.79+.21*visibility;
    }else if(mode==3.&&!inside){
      float shade=car?.14:.23+.46*max(0.,N.y);
      lighting*=1.-shade*(1.-visibility);
      spec*=1.-.48*(1.-visibility);
    }
    #ifdef STAINLESS
      float grainPitch=1.-smoothstep(.002,.012,fwidth(y));
      metal*=.822+.23*grain+.061*grainPitch*sin(y*292.);
      base*=.938+.086*grain;
      #ifndef LOW_POWER
        if(onShell(g,N)){
          float influence=.69+.22*fres;
          float blur=clamp(2.53+.65*grain-1.77*wear+.034*D,1.5,5.);
          spec*=.59;
          lighting*=.84;
          reflectedCar+=stationProbe(N,blur)*vec3(.751,.84,.925)*metal*influence;
        }
      #endif
    #endif
    metal*=1.+wear*1.29;
    vec3 rgb=base*lighting+(spec*metal)*vec3(.795,.86,.959)+reflectedCar;
    #ifdef FOLIAGE
      rgb+=base*vec3(.46,.37,.166)*sunlight*saturated(-dot(N,sun))*.47;
    #endif
    if(inside && y>3.14 && glow>1.1){
      float stripX=(abs(x)-halfWidth+.487);
      float lamp=.44+.61*band(abs(stripX)-.049,.068)+.027*sin(536.*x);
      base*=lamp*(.9+.103*smoothstep(.012,.176,abs(texUV.y-.5)));
    }
    #ifdef FACADES
      rgb+=smoothstep(.66,.931,paint.r)*vec3(.74,.411,.136)*(.32+.51*skyMix.z);
      rgb+=skyMix.z*roomLights(coord,paint,texUV);
    #endif
    if(glow< -10.5 && inside){
      vec3 led=mix(vec3(1.,.071,.012),vec3(.035,1.,.325),doorOpen);
      rgb=door>.016 && x*doorSide>0.?led*(2.8+.56*door):vec3(.103,.116,.115);
    }else if(glow< -2.5 && inside){
      rgb=base*(.042+2.24*switchState[clamp(int(-glow)-3,0,7)]);
    }else if(glow< -1.5&&car){
      float progress=door,side=x*doorSide;
      if(g>4.5){
        vec4 v=visitors[int(g)-5];
        progress=abs(v.w);
        side=(x-v.y)*v.z*v.w;
      }
      float flash=progress<.02?.0:progress<.98?.575+.425*sin(16.*time):.63;
      rgb=side>0.?base*(.09+flash*2.7):base*.073;
    }
    if(glow>0.){
      float selfLight=glow>=1.? (car?(y<1.9?13.:glow>1.1?3.5:1.93):5.72) : 1.03;
      rgb=mix(rgb,base*selfLight,min(glow,1.));
      if(inside && z<1.4 && glow>.4 && y<3.)rgb*=.178+.822*switchState[0];
      if(inside && z>1.4 && glow>1.1)rgb*=.034+.966*switchState[4];
      if(g==4. && z<.1 && glow>1. && y<1.92)rgb*=.19+.81*switchState[1];
    }
    float d=outdoor>.5?.00284:.0208-.0068*station;
    float air=exp(-max(0.,D-.6)*d*(inside?.62:1.));
    vec3 horizon=mix(vec3(.014,.022,.056),vec3(.45,.543,.66),skyMix.x)+skyMix.y*vec3(.149,.052,.021);
    vec3 fog=mix(mix(vec3(.007,.015,.026),vec3(.058,.094,.116),station),horizon,outdoor);
    rgb=mix(fog,rgb,glow>1.?.2+.8*air:air);
    gl_FragColor=vec4(max(rgb,0.),max(.007,metal*.71));
  }
`

export const skyLight = `
  varying vec3 v;
  uniform vec3 sunAxis,skyMix;
  uniform float sunlight;
  float random(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  float noise(vec2 p){
    vec2 a=floor(p),t=fract(p);
    t=t*t*(3.-2.*t);
    return mix(mix(random(a),random(a+vec2(1.,0.)),t.x),
               mix(random(a+vec2(0.,1.)),random(a+1.),t.x),t.y);
  }
  void main(){
    vec3 dir=normalize(v);
    float sun=max(0.,dot(dir,sunAxis));
    float e=max(0.,dir.y);
    float t=sqrt(smoothstep(0.,.684,e));
    float dawn=skyMix.y;
    vec3 zenith=mix(vec3(.003,.008,.024),vec3(.061,.218,.466),skyMix.x);
    vec3 rim=mix(vec3(.016,.031,.067),vec3(.697,.814,.977),skyMix.x);
    rim=mix(rim,vec3(1.138,.59,.351),dawn*(.534+.34*sun));
    vec3 sky=mix(rim,zenith,t);
    vec2 c=dir.xz*3.64/(e+.074);
    float pattern=noise(c)*.516+noise(c*2.18)*.271+noise(c*5.13)*.137+noise(c*11.09)*.076;
    vec3 cloud=mix(vec3(.034,.044,.066),vec3(1.13,1.05,.96),skyMix.x);
    cloud=mix(cloud,vec3(1.44,.688,.333),dawn*pow(sun,1.57));
    sky=mix(sky,cloud,smoothstep(.41,.769,pattern)*.71*smoothstep(.007,.123,e));
    vec3 lamp=mix(vec3(1.,.918,.783),vec3(1.,.535,.204),dawn);
    float disc=smoothstep(.999942,.999958,sun);
    sky+=lamp*sunlight*(.42*pow(sun,6.)+.69*pow(sun,44.)+1.91*pow(sun,380.)+5.*pow(sun,3160.)+23.*disc);
    vec2 field=dir.xz/(e+.49)*315.;
    float stars=step(.9968,random(floor(field)))*(1.-smoothstep(.04,.36,length(fract(field)-.5)));
    sky+=stars*smoothstep(.13,.688,e)*skyMix.z*.132;
    gl_FragColor=vec4(sky,0.);
  }`

// A single lens pass uses the HDR mip chain for soft bloom. Depth is kept
// for contact shading and, on hardware renderers, short glossy reflections.
const lens = `
  varying vec2 screen;
  uniform sampler2D beauty, depth;
  uniform vec2 film, dims;
  uniform float nearClip,farClip,quick;
  float sat(float x){return clamp(x,0.,1.);}
  float zDepth(vec2 q){
    float z=texture2D(depth,q).r;
    return nearClip*farClip/(farClip+z*(nearClip-farClip));
  }
  vec3 positionAt(vec2 q,float t){ return vec3((q*2.-1.)*film,-1.)*t; }
  vec3 glow(vec2 uv,float level){
    vec3 v=textureLod(beauty,uv,level).rgb;
    return max(vec3(0.),v-.53);
  }
  void main(){
    vec2 uv=screen; vec4 src=texture2D(beauty,uv);
    float z=zDepth(uv);
    vec3 p=positionAt(uv,z);
    vec3 n=normalize(cross(dFdx(p),dFdy(p))+vec3(.0,.0,.00000002));
    float origin=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    float ao=0.;
    if(z<55. && quick<.5){
      float span=clamp(.170/(film.y*z),.004,.156);
      vec2 offset=vec2(cos(origin*6.28),sin(origin*6.28));
      mat2 rot=mat2(-.737,-.675,.675,-.737);
      for(int i=0; i<TAPS;i++){
        offset=rot*offset;
        float q=(float(i)+.74)/float(TAPS);
        vec2 probe=uv+offset*vec2(dims.y/dims.x,1.)*(span*q*q+1.38/dims.y);
        vec3 pt=positionAt(probe,zDepth(probe))-p;
        float r=length(pt);
        ao+=max(0.,dot(pt,n)/(r+.0001)-.13)*(1.-smoothstep(.04,.54,r));
      }
      ao*=1.22/float(TAPS);
    }
    vec3 rgb=src.rgb*(1.-min(.49,ao));
    #ifndef LIGHTWEIGHT
      if(src.a>.154 && z<27.){
        vec3 ray=reflect(normalize(p),n);
        float stepSize=.062;
        for(int i=0;i<15;i++){
          stepSize*=1.381;
          vec3 dest=p+.009*n+ray*stepSize;
          vec2 q=.5-.5*(dest.xy/(film*dest.z));
          if(dest.z>-.05||min(q.x,q.y)<0.||max(q.x,q.y)>1.)break;
          float delta=-dest.z-zDepth(q);
          if(delta>.013&&delta<.055+stepSize*.19){
            vec2 edge=smoothstep(0.,.13,q)*smoothstep(0.,.13,1.-q);
            float k=edge.x*edge.y*(1.-smoothstep(11.,25.,z));
            vec3 bounce=textureLod(beauty,q,clamp(3.74-src.a*4.+.16*stepSize,.56,4.)).rgb;
            rgb+=min(vec3(2.1),bounce)*k*src.a*.235;
            break;
          }
        }
      }
    #endif
    float mip=max(0.,log2(dims.y/720.));
    vec3 haze=glow(uv,1.72+mip)*.077 + glow(uv,3.18+mip)*.092 +
               glow(uv,4.48+mip)*.142 + glow(uv,5.92+mip)*.12;
    vec3 halfTone=max(vec3(.001),(rgb+haze*vec3(1.03,1.,.971)));
    vec2 f=uv*2.-1.;
    float vignette=1.-.245*pow(dot(f*f,vec2(.74,.57)),1.56);
    vec3 v=halfTone*vignette*.866;
    float l=dot(v,vec3(.211,.715,.074));
    v+=vec3(-.004,.0018,.006)*max(0.,1.-l)+max(0.,l-.23)*vec3(.099,.035,-.036);
    v=max(vec3(.0001),v*1.045-l*.045);
    v=clamp(v*(2.51*v+.03)/(v*(2.43*v+.59)+.14),0.,1.);
    v=pow(v,vec3(.4464))*.985+.013;
    gl_FragColor=vec4(v+.012*(origin-.5),1.);
  }`

export class Lens {
  constructor(renderer, low) {
    this.renderer = renderer
    const half = renderer.extensions.has('EXT_color_buffer_float')
    const target = (this.target = new T.WebGLRenderTarget(2, 2, {
      minFilter: T.LinearMipmapLinearFilter,
      generateMipmaps: true,
      type: half ? T.HalfFloatType : T.UnsignedByteType,
      depthTexture: new T.DepthTexture(2, 2),
      samples: low ? 0 : Math.min(4, renderer.capabilities.maxSamples),
    }))
    const unis = (this.values = {
      beauty: { value: target.texture },
      depth: { value: target.depthTexture },
      film: { value: new T.Vector2() },
      dims: { value: new T.Vector2() },
      nearClip: { value: 0 },
      farClip: { value: 0 },
      quick: { value: 0 },
    })
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.material = new T.ShaderMaterial({
      defines: low ? { TAPS: 7, LIGHTWEIGHT: 1 } : { TAPS: 15 },
      depthTest: false,
      depthWrite: false,
      uniforms: unis,
      vertexShader: 'varying vec2 screen;void main(){screen=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: lens,
    })
    this.plane = new T.Mesh(new T.PlaneGeometry(2, 2), this.material)
    this.plane.frustumCulled = false
  }
  render(scene, camera, fast = false) {
    if (fast) {
      this.renderer.render(scene, camera)
      return
    }
    const { renderer, target, values } = this
    values.quick.value = renderer.getPixelRatio() < 0.7 ? 1 : 0
    const dims = renderer.getDrawingBufferSize(values.dims.value)
    if (dims.x !== target.width || dims.y !== target.height) target.setSize(dims.x, dims.y)
    const y = Math.tan((camera.fov * Math.PI) / 360)
    values.film.value.set(camera.aspect * y, y)
    values.nearClip.value = camera.near
    values.farClip.value = camera.far
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(this.plane, this.camera)
  }
  dispose() {
    this.plane.geometry.dispose()
    this.material.dispose()
    this.target.dispose()
  }
}
