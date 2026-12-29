/* The bake renderer. Not real time: every sprite is the average of a few
   hundred cheap raster passes, each with its own sub-pixel offset, its own
   point on the sun and on the sky (so shadows and the darkening between
   leaves are real, not painted), and its own coin toss for glass (so any
   number of panes overlap correctly in any order).

   The same shader renders the neutral bake (uTint = one grey) and the direct
   coloured bake it is judged against (uTint = the area colour). Glass absorbs
   by Beer-Lambert: colour = tint ^ depth. That is why one grey bake can be
   coloured later: tint.js inverts the power. */
import * as THREE from '../vendor/three.module.js';
export const GREY = .36;                         // linear transmission of one unit of neutral glass
export const TILT = 7 * Math.PI / 180;           // the camera looks down a little

const GLSL_STUDIO = `
// what the glass reflects: a bright soft room, one big window, a far strip
float box(vec3 d, vec3 c, vec3 ux, vec3 uy, vec2 s, float e){ float z=dot(d,c); if(z<=.05) return 0.; vec2 q=abs(vec2(dot(d,ux),dot(d,uy))/z)-s; return (1.-smoothstep(-e,e,q.x))*(1.-smoothstep(-e,e,q.y)); }
float studio(vec3 d, float rough){
  float y=d.y;
  float sky = y>0. ? mix(.5,.95,smoothstep(0.,.8,y)) : mix(.5,.14,smoothstep(0.,.55,-y));
  vec3 c=normalize(vec3(-.62,.62,.62)); vec3 ux=normalize(cross(vec3(0,1,0),c)); vec3 uy=cross(c,ux);
  float e=.05+rough;
  float w=box(d,c,ux,uy,vec2(.42,.55),e);
  // the window's glazing bar, so highlights read as light through a window
  float bar=smoothstep(.0,.05+rough,abs(dot(d,ux)/max(dot(d,c),.05)));
  w*=mix(.65,1.,bar);
  vec3 c2=normalize(vec3(.85,.25,-.25)); vec3 vx=normalize(cross(vec3(0,1,0),c2)); vec3 vy=cross(c2,vx);
  float s=box(d,c2,vx,vy,vec2(.12,1.1),e);
  return sky + 6.5*w + 3.*s;
}`;
const VERT = `
in vec4 aA; in vec4 aB; in vec2 aUv;
uniform mat4 uVP; uniform mat4 uKeyVP; uniform mat4 uSkyVP;
out vec3 vN; out vec3 vP; out vec2 vUv; flat out vec4 vA; flat out vec4 vB; out vec3 vK; out vec3 vS;
void main(){ vN=normal; vP=position; vUv=aUv; vA=aA; vB=aB; vec4 k=uKeyVP*vec4(position,1.); vK=k.xyz*.5+.5; vec4 s=uSkyVP*vec4(position,1.); vS=s.xyz*.5+.5; gl_Position=uVP*vec4(position,1.); }`;
const SHADOW_FRAG = `
in vec2 vUv; flat in vec4 vA; flat in vec4 vB; uniform float uFrame; uniform float uPass; out vec4 o;
float h(vec2 p){ uvec2 q=uvec2(ivec2(floor(p*64.))+ivec2(1<<20)); uint x=q.x*1664525u+q.y*22695477u+1013904223u; x^=x>>16; x*=2246822519u; x^=x>>13; x*=3266489917u; x^=x>>16; return float(x>>8)/16777216.; }
void main(){
  float k=vA.y; bool solid = k>.5&&k<1.5 || k>2.5&&k<5.5;
  // glass lets about half the light on: shadows between petals stay luminous
  float block = solid ? 1. : mix(.55,.25,vB.x);
  if(h(gl_FragCoord.xy+vec2(uFrame*37.,uFrame*11.)+vB.z*91.)>block) discard; // fresh noise each pass: a fixed sequence beats against the light's and prints a mesh
  o=vec4(gl_FragCoord.z,0.,0.,1.); }`;
const FRAG = `
precision highp float;
in vec3 vN; in vec3 vP; in vec2 vUv; flat in vec4 vA; flat in vec4 vB; in vec3 vK; in vec3 vS;
uniform sampler2D tKey, tSky, tLay; uniform float uPx; uniform vec3 uKeyDir, uSkyDir, uView, uTint, uTint2; uniform vec2 uKeyInfo;
uniform float uFrame, uPass, uFrost, uDark, uDepth; uniform int uBeads; uniform vec4 uBead[24];
out vec4 o;
${GLSL_STUDIO}
const vec3 KEY=vec3(-.5956,.6155,.5162);
float h(vec2 p){ uvec2 q=uvec2(ivec2(floor(p*64.))+ivec2(1<<20)); uint x=q.x*1664525u+q.y*22695477u+1013904223u; x^=x>>16; x*=2246822519u; x^=x>>13; x*=3266489917u; x^=x>>16; return float(x>>8)/16777216.; }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float r=0.; for(int a=0;a<8;a++){ vec3 g=vec3(a&1,(a>>1)&1,(a>>2)&1); vec3 w=mix(1.-f,f,g); r+=w.x*w.y*w.z*fract(sin(dot(i+g,vec3(127.1,311.7,74.7)))*43758.5453);} return r; }
float shadow(sampler2D t, vec3 q, float bias){ if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return 1.; return texture(t,q.xy).r < q.z - bias ? 0. : 1.; }
vec3 enc(vec3 x){ // soft shoulder: only true glints reach white
  x=max(x,0.); vec3 y=mix(x, .8+.2*(1.-exp(-(x-.8)/.2)), step(.8,x)); return pow(y,vec3(1./2.2)); }
void main(){
  vec3 N=normalize(vN); float nv=clamp(dot(N,uView),0.,1.);
  float kind=vA.y, thick=vA.x, tone=vA.z, vein=vA.w, clear=vB.x;
  bool stem=kind>.5&&kind<1.5, orb=kind>1.5&&kind<2.5, gold=kind>2.5&&kind<3.5, bead=kind>3.5&&kind<4.5, soil=kind>4.5&&kind<5.5, bell=kind>5.5;
  bool solid=stem||gold||bead||soil;
  if(vP.y<(soil? n3(vP*vec3(1.4,.1,1.4))*.9-.15 : -.15)) discard; // trunks and roots go on under the ground
  float u=vUv.x, v=vUv.y;
  float edge=1.-nv;
  bool pane=!solid&&!orb&&!bell;
  // ── glass: where on the pane are we? Rims are measured in sprite pixels, so they stay one crisp line at every size
  vec3 Px=dFdx(vP), Py=dFdy(vP); vec2 du=vec2(dFdx(u),dFdy(u)), dv=vec2(dFdx(v),dFdy(v));
  float fu=(1.-abs(u))/max(length(du),1e-4), fv=(1.-v)/max(length(dv),1e-4);
  vec3 Tu=normalize(Px*du.x+Py*du.y+vec3(1e-6)), Tv=normalize(Px*dv.x+Py*dv.y+vec3(1e-6));
  bool open=vein>1.5&&vein<2.5;                     // fans end in an open edge, so their rim runs round the top too
  bool far=open&&fv<fu; float fe=far?fv:fu;
  float rw=1.15*pow(uPx*.5,.6), wide=smoothstep(2.2,7.,2./max(length(du),1e-4)/(uPx*.5)); // needles are too thin to have a rim
  float rim=pane? (1.-smoothstep(rw*.45,rw*1.55,fe))*wide*step(-.5,vein) : 0.;
  float lside=smoothstep(-.25,.75,dot(far?Tv:Tu*sign(u),KEY));  // the rim toward the light is a bright line, the far one deep colour
  float gather=pane&&vein>-.5? max(smoothstep(.45,1.,abs(u)),open?smoothstep(.72,1.,v):0.) : 0.;
  // ── how much of the pane you see
  float alpha=1.;
  if(pane){ alpha=mix(.97,.06,pow(clear,.8)); alpha+=(1.-alpha)*(.42*gather*gather+.45*smoothstep(.35,.95,edge)); alpha=max(alpha,mix(.0,.9,clear)*pow(1.-v,mix(1.6,3.2,clear))); alpha=max(alpha,rim*mix(.92,.72,clear)); }
  if(orb){ alpha=mix(.97,.16,clear); alpha+=(1.-alpha)*.9*smoothstep(.22,.80,edge); }
  if(bell){ alpha=mix(.9,.30,clear); alpha+=(1.-alpha)*max(.85*smoothstep(.35,.9,edge),.6*smoothstep(.86,.99,v)); }
  if(!solid) alpha=mix(alpha,max(alpha,.82),uFrost*.8);
  // the gold and the earth live in their own untinted layer
  bool mine = uPass<.5 ? !(gold||soil) : uPass<1.5 ? (gold||soil) : true;
  if(uPass<.5 && (gold||soil)) discard;
  float toss=fract(h(gl_FragCoord.xy+vB.z*173.+floor(uFrame/8.)*vec2(17.,29.))+mod(uFrame,8.)*.6180340); // fresh offsets every 8 passes: with one fixed offset two panes toss in step, and their overlap prints as salt
  if(!mine||uPass>1.5){ if(toss>alpha) discard; }
  if(!mine){ o=vec4(0.); return; }
  // other panes on the same line of sight: glass over glass is deeper
  float crossed=solid?0.:1.-exp(-.55*max(0.,texelFetch(tLay,ivec2(gl_FragCoord.xy),0).r-thick*(bell||orb?.5:1.)));
  // ── light
  float bias = solid ? .9 : 1.9;
  float kb=bias*uKeyInfo.x;
  float ks=shadow(tKey,vK,kb), ss=shadow(tSky,vS,kb);
  // a little surface life: old glass is never perfectly flat
  vec3 bump=vec3(n3(vP*.55+vB.z*40.),n3(vP*.55+9.+vB.z*40.),n3(vP*.55+23.+vB.z*40.))-.5;
  if(stem){ vec3 q=vP*vec3(1.7,.32,1.7)+vB.z*40.; bump=vec3(n3(q),n3(q+9.)*.5+.25,n3(q+23.))-.5; bump+=.6*(vec3(n3(q*2.6),.5,n3(q*2.6+31.))-.5); }
  vec3 Ns=normalize(N+bump*(stem?.5:.22));
  float nl=dot(Ns,uKeyDir), sl=dot(Ns,uSkyDir);
  float front = nl>0.? nl:0., back = nl<0.? -nl:0.;
  float trans = stem?.0:.85;
  float key = (front + trans*back)*ks;
  float sky = ((sl>0.?sl:0.) + trans*(sl<0.?-sl:0.))*ss;
  float lit = 1.30*key + 1.15*sky + .09;
  // ── veins and thickness
  float d = thick*(.72+.5*tone);
  float path = 1./max(nv,.36);
  float vn=0.;
  if(vein>.5&&vein<1.5){ // midrib and side veins
    vn = exp(-u*u*90.)*(1.-v*.7) + .45*pow(.5+.5*cos((v*7.-abs(u)*1.5)*6.283),7.)*smoothstep(.02,.2,abs(u))*(1.-abs(u));
  } else if(vein>1.5&&vein<2.5){ // rays from the base, as in ginkgo
    vn = .7*pow(.5+.5*cos(u*18.),5.)*smoothstep(.1,.5,v)*(1.-.4*v);
  } else if(vein>2.5){ vn = .5*pow(.5+.5*cos(u*11.),4.)+.6*exp(-u*u*60.); }
  vec3 tint = mix(uTint,uTint2,vB.y);
  vec3 col;
  float gloss=.0;
  if(stem){
    float bark=.72+.56*n3(vec3(vP.x*1.9,vP.y*.35,vP.z*1.9));
    col = pow(tint,vec3(mix(1.75,1.15,v)))*mix(.55,.85,v)*bark*(lit+.25*key*pow(1.-nv,2.));
    col = mix(col, vec3(dot(col,vec3(.3,.6,.1)))*vec3(.62,1.,.8), uTint.r==uTint.g&&uTint.g==uTint.b?0.:.35); // ink: the direct bake's stems lean to the app's evergreen
    gloss=.55;
  } else if(gold){
    vec3 g=vec3(1.,.62,.2); vec3 R=reflect(-uView,Ns); col=g*(.55*lit+.55*min(studio(R,.35),2.4)); gloss=.35;
  } else if(soil){
    float s=n3(vP*1.3)*.45+n3(vP*3.3)*.55; col=mix(vec3(.050,.040,.034),vec3(.20,.155,.12),s*s*1.4)*lit; gloss=0.;
  } else if(bead){
    col=vec3(1.)*(.75+.25*nv); gloss=.6;
  } else {
    float deep = d*(orb? (.30+1.25*edge*edge+.45*nv) : bell? path*.8 : path*(.30+.62*(1.-v)*(1.-v)));
    if(pane){ deep*=mix(1.,.25,clear); deep+=thick*(.42*gather*gather+.75*rim*(1.-lside)); deep+=1.2*pow(1.-v,3.2)*clear*clear; } // colour gathers at the edge and at the foot, and thins to clear
    if(orb) deep*=mix(1.,.72,clear);
    deep+=crossed*mix(.62,.50,clear);
    deep += vn*.42*thick;
    vec3 body=pow(tint,vec3(deep*uDepth));
    if(uFrost>0.){ // withered glass clouds over
      float f=uFrost*(.55+.6*n3(vP*.9+4.)); body=mix(body,vec3(.62),clamp(f*.55,0.,.8)); }
    if(orb){ // a solid drop: light gathers low on the far side, the sky turns over
      vec3 t1=refract(-uView,N,1./1.42); float ch=-2.*dot(N,t1); vec3 N2=normalize(N+t1*ch); vec3 t2=refract(t1,-N2,1.42); if(dot(t2,t2)<.01) t2=reflect(t1,-N2);
      float inner=min(studio(t2,.5),2.4)*mix(.5,1.,ss*.5+ks*.5);
      vec3 L2=normalize(vec3(-uKeyDir.x,-uKeyDir.y,uKeyDir.z*.3));
      float caustic=pow(clamp(dot(N,L2)*.75+.25,0.,1.),5.)*(1.-pow(edge,6.));
      col=body*(.42*lit+.50*inner)+pow(tint,vec3(deep*.35))*caustic*.80*(.35+.65*ks);
      col*= .82+.18*smoothstep(0.,.3,v);
      if(clear>.01&&uBeads>0){ float q=length((uBead[0].xyz-vP)-uView*dot(uBead[0].xyz-vP,uView))/uBead[0].w; col+=pow(tint,vec3(.12))*.75*exp(-q*q*1.6); }
    } else {
      col=body*lit;
      // light carried inside the pane escapes along its rim
      col+=pow(tint,vec3(.35))*.38*pow(edge,2.4)*(1.-.5*uFrost);
      col+=pow(tint,vec3(deep*.55))*.30*back*ks;     // and sun behind a thin pane comes through it
    }
    gloss=mix(orb?1.7:1.25,.25,uFrost);
  }
  float shine=0.; vec3 refl=vec3(0.);
  if(gloss>0.){
    vec3 R=reflect(-uView,normalize(N+bump*(stem?.4:.12)+(vec3(h(gl_FragCoord.xy+uFrame),h(gl_FragCoord.yx+uFrame*1.7),h(gl_FragCoord.xy*1.3+uFrame*2.3))-.5)*(stem?.5:.10)));
    float F=(stem?.025:.085)+.75*pow(edge,5.);
    float occ=.35+.65*(.5*ss+.5*ks);
    refl=vec3(F*studio(R,stem?.5:.06)*gloss*occ);
  }
  if(!solid){ // one clean glint: the pane is slightly pillowed, so it catches the sun in a short stroke
    vec3 Nc=normalize(Ns+(pane?Tu*u*.55:vec3(0.))); vec3 H=normalize(mix(KEY,uKeyDir,.3)+uView);
    float g=pow(max(dot(Nc,H),0.),orb||bell?130.:110.)*(pane?wide:1.)*(.25+.75*ks);
    shine=(1.-.85*uFrost)*(g*mix(.75,1.25,clear)+rim*lside*mix(.50,.85,clear)+(bell?.45*smoothstep(.90,.99,v)*lside:0.)+(orb?.30*clear*smoothstep(.55,.85,edge)*max(0.,dot(N,KEY)):0.));
    refl+=pow(tint,vec3(.05))*shine;
  }
  // reflections sit on the surface, however clear the glass under them is
  if(uPass<1.5&&!solid){ float ra=clamp(dot(refl,vec3(.3333))*1.1,0.,1.), full=1.-(1.-alpha)*(1.-ra); if(toss>full) discard; col=(col*alpha+refl)/max(full,.02); }
  else col+=refl;
  if(uPass>2.5){ o=vec4(vec3(vB.y),1.); return; } // which of two colours (Braidstem)
  if(uPass>1.5){ // the lantern's own light, at dusk
    vec3 warm=vec3(1.,.80,.46); vec3 g=vec3(0.);
    if(bead) g=vec3(1.,.95,.78);
    else for(int i=0;i<uBeads;i++){ vec3 q=uBead[i].xyz-vP; float r=uBead[i].w, dd=dot(q,q)/(r*r); float f=1./(1.+dd*dd*.35); float nn=bell?.8:max(0.,dot(N,normalize(q))); g+=warm*nn*(bell?.95*exp(-dd*.34):.16*f)*step(dd,24.); }
    o=vec4(min(g,vec3(1.)),1.); return; }
  o=vec4(enc(col),1.);
}`;

// how much glass lies along each line of sight, in front of anything solid
const LAY_FRAG = `
precision highp float; in vec3 vP; in vec2 vUv; flat in vec4 vA; flat in vec4 vB; uniform float uPass; out vec4 o;
void main(){ float k=vA.y; bool solid=k>.5&&k<1.5||k>2.5&&k<5.5; if(vP.y<-.15) discard; if(uPass<0.?!solid:solid) discard; o=vec4(k>1.5?vA.x*.5:vA.x,0.,0.,1.); }`;
const FS = 'in vec3 position; void main(){ gl_Position=vec4(position,1.); }';
export class Baker {
  constructor() {
    this.r = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    this.r.autoClear = false; this.r.outputColorSpace = THREE.LinearSRGBColorSpace; this.r.setClearColor(0, 0);
    this.gl = this.r.getContext(); this.gl.getExtension('EXT_float_blend'); this.gl.getExtension('EXT_color_buffer_float');
    const sh = () => new THREE.WebGLRenderTarget(768, 768, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.sKey = sh(); this.sSky = sh();
    this.U = {}; for (const k of ['uVP', 'uKeyVP', 'uSkyVP']) this.U[k] = { value: new THREE.Matrix4() };
    Object.assign(this.U, { tKey: { value: this.sKey.texture }, tSky: { value: this.sSky.texture }, uKeyDir: { value: new THREE.Vector3() }, uSkyDir: { value: new THREE.Vector3() }, uView: { value: new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT)) },
      tLay: { value: null }, uPx: { value: 2 }, uTint: { value: new THREE.Vector3() }, uTint2: { value: new THREE.Vector3() }, uKeyInfo: { value: new THREE.Vector2() }, uFrame: { value: 0 }, uPass: { value: 0 }, uFrost: { value: 0 }, uDark: { value: 0 }, uDepth: { value: 1 }, uBeads: { value: 0 }, uBead: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) } });
    const base = { glslVersion: THREE.GLSL3, uniforms: this.U, side: THREE.FrontSide };
    this.mat = new THREE.ShaderMaterial({ ...base, vertexShader: VERT, fragmentShader: FRAG });
    const sv = VERT.replace('gl_Position=uVP', 'gl_Position=uVP'); this.smat = new THREE.ShaderMaterial({ ...base, vertexShader: sv, fragmentShader: SHADOW_FRAG, side: THREE.DoubleSide });
    this.lmatS = new THREE.ShaderMaterial({ ...base, uniforms: { ...this.U, uPass: { value: -1 } }, vertexShader: VERT, fragmentShader: LAY_FRAG, colorWrite: false });
    this.lmat = new THREE.ShaderMaterial({ ...base, uniforms: { ...this.U, uPass: { value: 1 } }, vertexShader: VERT, fragmentShader: LAY_FRAG, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.tri.frustumCulled = false; this.triScene = new THREE.Scene(); this.triScene.add(this.tri); this.cam = new THREE.Camera();
    this.tri.material = this.add = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS, fragmentShader: 'precision highp float; uniform sampler2D t; out vec4 o; void main(){ o=texelFetch(t,ivec2(gl_FragCoord.xy),0); }', uniforms: { t: { value: null } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false });
  }
  load(plant) {
    if (this.mesh) { this.mesh.geometry.dispose(); }
    const g = new THREE.BufferGeometry(); const f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(plant.pos, 3)); g.setAttribute('normal', f(plant.nor, 3)); g.setAttribute('aUv', f(plant.uv, 2)); g.setAttribute('aA', f(plant.a, 4)); g.setAttribute('aB', f(plant.b, 4)); g.setIndex(plant.idx);
    g.computeBoundingSphere(); this.bs = g.boundingSphere;
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    const c = Math.cos(TILT), s = Math.sin(TILT); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < plant.pos.length; i += 3) { const X = plant.pos[i], Y = plant.pos[i + 1] * c - plant.pos[i + 2] * s; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    this.box = { x0, x1, y0, y1 };
    const b = (plant.beads || []).slice(0, 24); this.U.uBeads.value = b.length; b.forEach((q, i) => this.U.uBead.value[i].set(...q));
    this.tris = plant.idx.length / 3;
  }
  lightMat(dir, out) {
    const R = this.bs.radius * 1.02, c = this.bs.center;
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, R * 2.4); cam.position.copy(c).addScaledVector(dir, R * 1.2); cam.up.set(0, .01, 1); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    this.U.uKeyInfo.value.set(1 / (R * 2.4), 0); return out.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  }
  /* px: pixels per unit. Returns { data: Float32Array rgba premultiplied,
     display-referred, top row first; w, h, baseX, baseY } */
  shoot({ px = 2, pad = 1.5, samples = 192, tint = GREY, tint2 = null, pass = 0, frost = 0, dark = 0 }) {
    const { x0, x1, y0, y1 } = this.box, U = this.U, r = this.r;
    const left = Math.floor((x0 - pad) * px), right = Math.ceil((x1 + pad) * px), bot = Math.floor((Math.min(y0, 0) - pad) * px), top = Math.ceil((y1 + pad) * px), w = right - left, h = top - bot;
    const V3 = t => (typeof t === 'number' ? [t, t, t] : t);
    U.uTint.value.set(...V3(tint)); U.uTint2.value.set(...V3(tint2 ?? tint)); U.uPass.value = pass; U.uFrost.value = frost; U.uDark.value = dark;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const lay = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); U.tLay.value = lay.texture; U.uPx.value = px;
    const acc = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    r.setRenderTarget(acc); r.clear();
    const c = Math.cos(TILT), s = Math.sin(TILT), D = 400, frac = x => x - Math.floor(x);
    const K0 = new THREE.Vector3(-.60, .62, .52).normalize(), kx = new THREE.Vector3(.65, 0, .75).normalize(), ky = new THREE.Vector3().crossVectors(K0, kx).normalize();
    for (let f = 0; f < samples; f++) {
      const q = i => frac(.5 + f * [.7548776662, .5698402910, .8191725134, .6710436067, .5497004779, .4501, .3819660113][i]);
      U.uFrame.value = f;
      // sun: a wide soft disc. sky: cosine-weighted, plus a little bounce from below
      const a = q(0) * 6.28318, rr = Math.sqrt(q(1)) * .26; U.uKeyDir.value.copy(K0).addScaledVector(kx, Math.cos(a) * rr).addScaledVector(ky, Math.sin(a) * rr).normalize();
      const a2 = q(2) * 6.28318, u2 = q(3), st = Math.sqrt(u2); U.uSkyDir.value.set(Math.cos(a2) * st, (f % 7 === 3 ? -.45 : 1) * Math.sqrt(1 - u2) + .05, Math.sin(a2) * st + .25).normalize();
      this.lightMat(U.uKeyDir.value, U.uKeyVP.value); this.lightMat(U.uSkyDir.value, U.uSkyVP.value);
      this.mesh.material = this.smat;
      for (const [t, m] of [[this.sKey, U.uKeyVP], [this.sSky, U.uSkyVP]]) { U.uVP.value.copy(m.value); r.setRenderTarget(t); r.setClearColor(0xffffff, 1); r.clear(); r.render(this.scene, this.cam); }
      // gaussian pixel filter, by jitter
      const g = Math.sqrt(-2 * Math.log(1 - q(4) * .98)) * .40, ga = q(5) * 6.28318, jx = Math.cos(ga) * g / px, jy = Math.sin(ga) * g / px;
      const L = left / px + jx, R = right / px + jx, B = bot / px + jy, T = top / px + jy;
      U.uVP.value.set(2 / (R - L), 0, 0, -(R + L) / (R - L), 0, 2 * c / (T - B), -2 * s / (T - B), -(T + B) / (T - B), 0, -s / D, -c / D, 0, 0, 0, 0, 1);
      r.setRenderTarget(lay); r.setClearColor(0, 0); r.clear(); for (const m of [this.lmatS, this.lmat]) { this.mesh.material = m; r.render(this.scene, this.cam); }
      this.mesh.material = this.mat; r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.cam);
      this.add.uniforms.t.value = rt.texture; r.setRenderTarget(acc); r.render(this.triScene, this.cam);
    }
    const buf = new Float32Array(w * h * 4); r.readRenderTargetPixels(acc, 0, 0, w, h, buf); r.setRenderTarget(null); rt.dispose(); lay.dispose(); acc.dispose();
    const out = new Float32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w * 4; x++) out[y * w * 4 + x] = buf[(h - 1 - y) * w * 4 + x] / samples;
    return { data: out, w, h, baseX: -left, baseY: top };
  }
  project([x, y, z], px, s) { return [+(s.baseX + x * px).toFixed(1), +(s.baseY - (y * Math.cos(TILT) - z * Math.sin(TILT)) * px).toFixed(1)]; }
}
export function toCanvas(s) {
  const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; const im = new ImageData(s.w, s.h), d = s.data;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a > .002) { for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, d[i + k] / a * 255 + .5); im.data[i + 3] = Math.min(255, a * 255 + .5); } }
  c.getContext('2d').putImageData(im, 0, 0); return c;
}
