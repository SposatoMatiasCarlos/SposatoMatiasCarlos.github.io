import{$ as nr,A,B,D as aa,E as i,F as a,G as o,J as s,K as c,L as l,M as u,N,O,P,Q,R as ee,S,T,U as te,V,W as ne,Y as re,Z as ie,a as ae,at as v,b as oe,c as y,ct,et,i as le,it,m,n as de,o as ce,ot as x,r as tt,rt,s as nt,st as h,t as ue,tt as C,w,x as at,y as ot,z}from"./pace-DPioma-j.js";import{t as st}from"./index-BJnXd5Kc.js";var E={scafo:{color:`#eceeed`,roughness:.34,coat:[1,.045],gain:1.7},coperta:{color:`#e6e7e5`,roughness:.42,coat:[.4,.22],relief:[.09,-.34]},console:{color:`#e8e9e7`,roughness:.34,coat:[.9,.08]},fascia:{color:`#0d1a35`,roughness:.16,coat:[1,.03],gain:2.2,plain:!0},calpestio:{color:`#ffffff`,roughness:.62,relief:[.05,.1]},cuscini:{color:`#ddd6c9`,roughness:.55,relief:[.075,.3]},risvolti:{color:`#14264d`,roughness:.5,relief:[.075,.3]},volante:{color:`#0d1013`,roughness:.48,relief:[.05,.4]},nero:{color:`#0c0e11`,roughness:.42},acciaio:{color:`#d2d6d9`,metalness:1,roughness:.14},catena:{color:`#ccd3d9`,metalness:.35,roughness:.35},zinco:{color:`#b4b8ba`,metalness:.7,roughness:.4},batteria:{color:`#2a3038`,roughness:.42,coat:[.6,.2]},tacche:{color:`#e8edf2`,roughness:.4},quadranti:{color:`#05070a`,roughness:.35,plain:!0},schermo:{color:`#020304`,roughness:.1,coat:[1,.03],plain:!0},lente:{color:`#020304`,roughness:.1,coat:[1,.03]},logo:{color:`#0a0c10`,roughness:.35,plain:!0},vetro:{color:`#101a20`,roughness:.02,opacity:.2},acqua:{color:`#2f8bff`,roughness:.06,opacity:.55,plain:!0},led:{color:`#20242a`,roughness:.4},led_sub:{color:`#20242a`,roughness:.4},faretti:{color:`#20242a`,roughness:.4},via_rossa:{color:`#d8322b`,roughness:.3},via_verde:{color:`#209d55`,roughness:.3},via_bianca:{color:`#ffffff`,roughness:.3}},D=Object.keys(E),f=e=>D.indexOf(e),k={uTime:{value:0},uGlow:{value:0},uGlowColor:{value:new A(`#4aa8ff`)},uGhost:{value:0},uFilm:{value:1},uVia:{value:new x},uLampAt:{value:Array.from({length:5},()=>new h)},uLampColor:{value:Array.from({length:5},()=>new h)},uRipple:{value:null},uLeds:{value:null},uDials:{value:null},uPlotter:{value:null},uLogo:{value:null}},se=`#include <common>
    attribute float role;
    uniform vec4 uLooks[${D.length*3}];
    uniform float uShade;
    varying vec4 vPaint, vCoat;
    varying vec3 vSpot, vSide, vPlace, vRelief;
    varying vec2 vOwn;
    varying float vRole, vShade;`,lt=`#include <begin_vertex>
    int look = int(role + 0.5) * 3;
    vec4 more = uLooks[look + 2];
    vPaint = uLooks[look];
    vCoat = uLooks[look + 1];
    vRelief = more.xyz;
    vShade = uShade * more.w;
    vRole = role;
    vSpot = position;
    vSide = normal;
    vOwn = uv1;
    vPlace = (modelMatrix * vec4(position, 1.0)).xyz;`,ut=`#include <common>
    ${D.map((e,t)=>`#define ${e.toUpperCase()} ${t}`).join(`
    `)}
    
    vec3 film(vec3 c) {
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c / 0.6;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
    }
    varying vec4 vPaint, vCoat;
    varying vec3 vSpot, vSide, vPlace, vRelief;
    varying vec2 vOwn;
    varying float vRole, vShade;
    uniform sampler2D uTeak, uVinyl, uGrip, uRipple, uLeds, uDials, uPlotter, uLogo;
    uniform float uTime, uGlow, uGhost, uFilm, uMark, uMarkLight;
    uniform vec3 uGlowColor, uMarkColor, uVia;
    uniform vec4 uLampAt[5], uLampColor[5];
    uniform mat3 normalMatrix;
    const vec3 GHOST = vec3(0.09, 0.22, 0.50);
    vec3 shown(vec3 light) { return uFilm > 0.5 ? sRGBTransferOETF(vec4(film(light), 1.0)).rgb : light; }`,dt=`
    int role = int(vRole + 0.5);
    if (uGhost > 0.995 && role != VETRO && role != ACQUA) {
        if (role >= LED) discard;
        float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 2.0);
        gl_FragColor = vec4(shown(GHOST * (0.006 + 0.20 * rim)), 0.030 + 0.08 * rim);
        return;
    }`,en=`#include <color_fragment>
    diffuseColor = vec4(vPaint.rgb, vRelief.z);
    if (role == SCAFO) {
        // Antivegetativa scura, un filo di scafo bagnato sopra il pelo dell'acqua, poi il bianco.
        float wet = smoothstep(0.135, 0.050, vSpot.y + 0.012 * sin(vSpot.x * 9.0) * sin(vSpot.x * 3.7 + 1.0));
        diffuseColor.rgb = mix(vec3(0.010, 0.022, 0.050), diffuseColor.rgb * (1.0 - 0.45 * wet), smoothstep(0.036, 0.056, vSpot.y));
    } else if (role == CALPESTIO) {
        vec3 grain = texture2D(uTeak, vSpot.xz / vec2(1.5, 0.42)).rgb;
        diffuseColor.rgb *= grain * (0.86 + 0.28 * fract(sin(floor(vSpot.z / 0.07 + 0.5) * 91.7) * 437.5)) * 1.9;
    } else if (role == LOGO) diffuseColor.a = texture2D(uLogo, vOwn).a;
    float ripple = 0.0;
    if (role == ACQUA) {
        // Acqua in sentina: un velo di luce che si muove, e alle due estremità sfuma invece di finire di taglio.
        vec2 at = vSpot.xz * 0.42;
        float a = texture2D(uRipple, at + vec2(0.030, 0.021) * uTime).z, b = texture2D(uRipple, at * 1.31 - vec2(0.026, -0.024) * uTime).z;
        ripple = pow(1.0 - clamp(abs(a - b) * 1.35, 0.0, 1.0), 4.0);
        diffuseColor.a = (0.34 + 0.26 * uMark + 0.30 * ripple) * smoothstep(-3.7, -2.9, vSpot.x) * smoothstep(0.6, -0.5, vSpot.x);
    }
    diffuseColor.rgb = mix(diffuseColor.rgb, uMarkColor, uMark);`,tn=`#include <normal_fragment_maps>
    if (vRelief.x > 0.0) {
        vec3 side = normalize(vSide), w = abs(side);
        bool top = w.y > w.x && w.y > w.z, across = w.x > w.z, walk = vRelief.y < 0.0;
        vec2 at = (top ? vSpot.xz : across ? vSpot.zy : vSpot.xy) / vRelief.x;
        vec2 bump = ((walk ? texture2D(uGrip, at) : texture2D(uVinyl, at)).xy - 0.5) * abs(vRelief.y);
        if (walk) bump *= smoothstep(0.90, 0.985, side.y);
        normal = normalize(normal + normalMatrix * (top ? vec3(bump.x, 0.0, bump.y) : across ? vec3(0.0, bump.y, bump.x) : vec3(bump, 0.0)));
    }`,nn=`#include <emissivemap_fragment>
    if ((role == SCAFO || role == FASCIA) && uGlow > 0.004) {
        // I fari subacquei rimbalzano sull'acqua: linee chiare che tremolano sulle fiancate.
        vec2 at = vec2(vSpot.x * 0.16, vSpot.y * 0.30);
        float a = texture2D(uRipple, at + vec2(0.021, 0.013) * uTime).z, b = texture2D(uRipple, at * 1.27 - vec2(0.017, -0.019) * uTime).z;
        float line = pow(1.0 - clamp(abs(a - b) * 1.35, 0.0, 1.0), 5.0);
        float aft = exp(-0.42 * max(vSpot.x + 4.3, 0.0)), low = pow(smoothstep(0.62, -0.05, vSpot.y), 2.0);
        float down = 0.45 + 0.55 * clamp(0.35 - normalize(vSide).y, 0.0, 1.0);
        totalEmissiveRadiance += mix(uGlowColor * uGlowColor, uGlowColor, 0.3) * diffuseColor.rgb * (0.55 + 0.75 * line) * low * down * (0.42 + 0.95 * aft) * uGlow;
    }
    if (role == FASCIA) {
        // Due finestrini per lato, un metro l'uno, con la luce della cabina accesa dentro.
        float along = (vSpot.x - 0.55) / 1.13, x = fract(along) * 1.13, inside = step(0.0, along) * step(along, 2.0);
        vec2 q = abs(vec2(x - 0.5, (0.5 - vOwn.y) * 0.235)) - vec2(0.445, 0.055);
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.030, edge = fwidth(d) + 0.0015;
        float lit = smoothstep(edge, -edge, d) * inside, frame = smoothstep(0.008 + edge, 0.008 - edge, abs(d - 0.006)) * inside;
        // Dentro si intuiscono la tendina e la lampada, più chiara da un lato.
        vec2 to = vec2(x - 0.28, (0.20 - vOwn.y) * 0.20);
        float curtain = 1.0 - 0.30 * smoothstep(0.55, 0.62, x) * (0.6 + 0.4 * sin(x * 170.0));
        totalEmissiveRadiance += vec3(1.0, 0.58, 0.24) * (0.16 + 0.95 * exp(-26.0 * dot(to, to))) * curtain * lit * (0.10 + 0.90 * uGlow) * 0.75;
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.42, 0.45, 0.48), frame), vec3(0.01), lit);
    } else if (role == QUADRANTI) totalEmissiveRadiance += texture2D(uDials, vOwn).rgb * 1.1;
    else if (role == SCHERMO) totalEmissiveRadiance += texture2D(uPlotter, vOwn).rgb * 0.9;
    else if (role == ACQUA) totalEmissiveRadiance += mix(vec3(0.0015, 0.0235, 0.1438), uMarkColor * 0.42, uMark) * (0.45 + 1.6 * ripple);
    // Al centro la striscia brucia verso il bianco, come in fotografia.
    else if (role == LED || role == LED_SUB) totalEmissiveRadiance += mix(uGlowColor, vec3(1.0), 0.25) * uGlow * 2.6;
    else if (role == FARETTI) totalEmissiveRadiance += vec3(1.0, 0.6939, 0.3916) * uGlow * 4.0;
    else if (role >= VIA_ROSSA) totalEmissiveRadiance += vPaint.rgb * (0.04 + 2.9 * (role == VIA_ROSSA ? uVia.x : role == VIA_VERDE ? uVia.y : uVia.z));
    totalEmissiveRadiance += vec3(0.0284, 0.2159, 1.0) * uMarkLight;`,rn=`#include <lights_physical_fragment>
    #ifdef USE_CLEARCOAT
        material.clearcoat = vCoat.y;
        material.clearcoatRoughness = min(max(vCoat.z, 0.045) + geometryRoughness, 1.0);
    #endif`,an=`#include <lights_fragment_begin>
    for (int i = 0; i < 5; i++) {
        vec4 at = uLampAt[i], color = uLampColor[i];
        vec3 to = at.xyz - vPlace;
        float far = length(to);
        if (far >= at.w || color.r + color.g + color.b < 0.001) continue;
        directLight.direction = normalize((viewMatrix * vec4(to, 0.0)).xyz);
        directLight.color = color.rgb * pow2(1.0 - pow4(far / at.w)) / max(pow(far, color.w), 0.01);
        directLight.visible = true;
        #ifdef USE_CLEARCOAT
            RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        #else
            reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * RECIPROCAL_PI * material.diffuseContribution;
        #endif
    }`,on=`#include <lights_fragment_maps>
    irradiance *= vCoat.w;
    radiance *= vCoat.w;
    clearcoatRadiance *= vCoat.w;`,sn=`#include <lights_fragment_end>
    if (vShade * uGlow > 0.004) {
        float led = texture2D(uLeds, vOwn).r;
        reflectedLight.directDiffuse += mix(uGlowColor * uGlowColor, vec3(1.0), 0.04 + 0.12 * led * led) * diffuseColor.rgb * led * led * uGlow * 3.0;
    }`,cn=`
    // Quello che si somma a ciò che sta dietro va pesato, altrimenti dove i pezzi si sovrappongono brucia in bianco.
    float weight = 1.0;
    if (role == VETRO) {
        diffuseColor.a = weight = clamp(diffuseColor.a * (1.0 - uGhost * 0.8) + max(totalSpecular.r, max(totalSpecular.g, totalSpecular.b)), 0.0, 1.0);
    } else if (role == ACQUA || role == LOGO) weight = diffuseColor.a;
    else {
        float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0), gone = role >= LED ? 1.0 - uGhost : 1.0;
        diffuseColor.a = mix(1.0, 0.030 + 0.08 * rim, uGhost) * gone;
        outgoingLight = (outgoingLight * diffuseColor.a * diffuseColor.a * (1.0 - uGhost) + GHOST * (0.006 + 0.20 * rim) * uGhost) * gone;
    }
    gl_FragColor = vec4(shown(outgoingLight) * weight, diffuseColor.a);`,ln=class{occlusion;lite;textures={uTeak:ot(`#b98f63`,`#5e3a1e`),uVinyl:m(26,1.1),uGrip:m(20,1.9)};looks;constructor(e,t){this.occlusion=e,this.lite=t,this.looks=Object.values(E).flatMap(({color:e,roughness:n,metalness:r=0,coat:[i,a]=[0,0],gain:o=1,relief:[s,c]=[0,0],opacity:l=1,plain:u})=>{let{r:N,g:O,b:P}=new A(e);return[new h(N,O,P,t?z.lerp(n,a,i*.7):n),new h(r,i,a,o),new h(s,c,l,+!u)]})}make(e){let t=this.lite?new ne:new te({clearcoat:1});return t.setValues({side:2,aoMap:this.occlusion,toneMapped:!1,...F}),t.onBeforeCompile=t=>{let n=(e,n)=>{t.fragmentShader=t.fragmentShader.replace(`#include <${e}>`,n)};Object.assign(t.uniforms,k,{uLooks:{value:this.looks}},e);for(let[e,n]of Object.entries(this.textures))t.uniforms[e]={value:n};t.vertexShader=t.vertexShader.replace(`#include <common>`,se).replace(`#include <begin_vertex>`,lt),n(`common`,ut),n(`clipping_planes_fragment`,dt),n(`color_fragment`,en),n(`roughnessmap_fragment`,`float roughnessFactor = vPaint.a;`),n(`metalnessmap_fragment`,`float metalnessFactor = vCoat.x;`),n(`normal_fragment_maps`,tn),n(`emissivemap_fragment`,nn),n(`lights_physical_fragment`,rn),n(`lights_fragment_begin`,an),n(`lights_fragment_maps`,on),n(`lights_fragment_end`,sn),n(`aomap_fragment`,oe.aomap_fragment.replace(`aoMapIntensity`,`vShade`)),n(`opaque_fragment`,cn)},t.customProgramCacheKey=()=>`barca`,t}},F={blending:0,depthWrite:!0},j={blending:5,blendSrc:201,blendDst:205,depthWrite:!1},un=class extends s{constructor(e){let t=Float32Array.from({length:192},()=>Math.random()),n=new T().setAttribute(`position`,new w(t,3));super(n,new C({...j,transparent:!0,uniforms:{uTime:k.uTime,uPower:{value:0},uDepth:{value:e},uScale:{value:1}},vertexShader:`
                uniform float uTime, uPower, uDepth, uScale;
                varying float vShow;
                void main() {
                    float life = fract(position.y + uTime * (0.26 + 0.20 * position.x)), away = 1.0 - (1.0 - life) * (1.0 - life);
                    vec3 at = vec3(-0.05 - away * (0.10 + 0.42 * position.z), life * uDepth, (position.x - 0.5) * (0.06 + 0.40 * life));
                    at.xz += 0.018 * sin(uTime * 4.0 + position.xy * 40.0) * life;
                    vec4 seen = modelViewMatrix * vec4(at, 1.0);
                    gl_Position = projectionMatrix * seen;
                    gl_PointSize = max(uScale * mix(0.012, 0.032, position.z * position.z) * (0.6 + 0.6 * life) / -seen.z, 1.5);
                    vShow = uPower * smoothstep(0.0, 0.08, life) * smoothstep(1.0, 0.86, life);
                }`,fragmentShader:`
                varying float vShow;
                void main() {
                    // Una sfera d'aria: chiara sul bordo, con un punto di luce in alto.
                    vec2 p = gl_PointCoord * 2.0 - 1.0;
                    float r = length(p), spark = smoothstep(0.45, 0.0, length(p - vec2(-0.3, -0.35)));
                    float alpha = (0.16 + 0.55 * smoothstep(0.45, 0.85, r) + 0.6 * spark) * smoothstep(1.0, 0.86, r) * vShow;
                    gl_FragColor = vec4(vec3(0.62, 0.84, 1.0) * alpha, alpha);
                }`})),this.frustumCulled=!1,this.renderOrder=6;let r=new v;this.onBeforeRender=(e,t,n)=>{this.material.uniforms.uScale.value=e.getDrawingBufferSize(r).y*n.projectionMatrix.elements[5]/2}}set power(e){this.visible=e>.01,this.material.uniforms.uPower.value=e}dispose(){this.geometry.dispose(),this.material.dispose()}};function M(e,t,n){let r=document.createElement(`canvas`);r.width=e,r.height=t,n(r.getContext(`2d`));let i=new aa(r);return i.colorSpace=nr,i.flipY=!1,i}var d=`'Archivo', 'Segoe UI', sans-serif`;function p(e,t,n,r,i,a,o){let s=Math.PI*.75,c=Math.PI*2.25;e.lineCap=`round`,e.lineWidth=r*.11,e.strokeStyle=`#1c2f4d`,e.beginPath(),e.arc(t,n,r,s,c),e.stroke(),e.strokeStyle=`#4aa8ff`,e.beginPath(),e.arc(t,n,r,s,s+(c-s)*i),e.stroke(),e.fillStyle=`#ffffff`,e.textAlign=`center`,e.font=`600 ${r*.62}px ${d}`,e.fillText(a,t,n+r*.2),e.fillStyle=`#8fa9cc`,e.font=`500 ${r*.23}px ${d}`,e.fillText(o,t,n+r*.56)}async function dn(e){let t=new Image;return t.src=e,await t.decode(),M(1024,709,e=>e.drawImage(t,0,0,1024,709))}var er=`/yachtsvoiliers/`,tr=.43;function e(e,t){let n=(e-.5- -.147)*Math.PI*2,r=z.degToRad(t);return new x(Math.cos(n)*Math.cos(r),Math.sin(r),Math.sin(n)*Math.cos(r))}var t=e(.355,5.9),rr=e(.6,9),n=e=>`vec3(${e.toArray().map(e=>e.toFixed(5)).join(`, `)})`,L=`
    uniform sampler2D uSky;
    const vec3 MOON = ${n(t)}, MOON_SIDE = ${n(t.clone().setY(0).normalize())};

    // Alta dinamica in 8 bit: valore = 8 * c^3, come lo scrive tools/cielo.
    vec3 bright(vec3 c) { return 8.0 * c * c * c; }

    float around(vec2 p) { return atan(p.y, p.x) / 6.2831853 + 0.5 + ${(-.147).toFixed(4)}; }

    // Il chiarore della ripresa attorno alla luna è molto più largo di lei: resta l'alone, il resto si smorza.
    float calm(float side, float halo) { return 1.0 - 0.55 * smoothstep(0.72, 0.97, side) * (1.0 - smoothstep(0.975, 0.998, halo)); }

    // u: dove si guarda lungo l'orizzonte; side: quanto verso la luna; away e up: quanto in fuori e quanto in alto.
    vec3 skyBand(float u, float side, float away, float up, float lod) {
        float halo = (away * side * ${Math.hypot(t.x,t.z).toFixed(5)} + up * MOON.y) / length(vec2(away, up));
        return bright(textureLod(uSky, vec2(u, 1.0 - min(atan(away, up) * 0.63661977, 0.998)), lod).rgb) * calm(side, halo);
    }

    vec3 skyAt(vec3 dir, float lod) {
        float away = length(dir.xz) + 1e-5;
        return skyBand(around(dir.xz), dot(dir.xz, MOON_SIDE.xz) / away, away, dir.y, lod);
    }`,R=`
    vec3 shown(vec3 c, float grain) {
        c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
        return sRGBTransferOETF(vec4(c, 1.0)).rgb + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;
    }`,ir=class{uniforms={uSky:{value:null},uTime:{value:0}};mesh;file;width;constructor(e){[this.file,this.width]=e<8192?[`mare-piccolo`,4096]:e<12288?[`mare-medio`,8192]:[`mare`,12288];let t=new T;t.setAttribute(`position`,new w(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));let n=new C({uniforms:{...this.uniforms,uCoast:{value:null},uCoastLod:{value:0},uInverse:{value:new B},uEye:{value:new x}},blending:0,depthWrite:!1,toneMapped:!1,vertexShader:`
                uniform mat4 uInverse;
                varying vec4 vFar;
                void main() {
                    vFar = uInverse * vec4(position.xy, 1.0, 1.0);
                    gl_Position = vec4(position.xy, 1.0, 1.0);
                }`,fragmentShader:`
                ${L}
                ${R}
                uniform sampler2D uCoast;
                uniform float uCoastLod, uTime;
                uniform vec3 uEye;
                varying vec4 vFar;

                float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }

                vec3 stars(vec3 dir) {
                    vec3 q = dir * 210.0, id = floor(q), f = fract(q) - 0.5;
                    float n = hash(id);
                    if (n < 0.9905) return vec3(0.0);
                    vec3 off = (vec3(hash(id + 7.1), hash(id + 13.7), hash(id + 19.3)) - 0.5) * 0.7;
                    float size = mix(0.055, 0.12, fract(n * 91.7));
                    float glow = smoothstep(size, 0.0, length(f - off)) * mix(0.25, 1.0, fract(n * 513.3));
                    glow *= 0.82 + 0.18 * sin(uTime * (1.0 + 3.0 * fract(n * 37.0)) + n * 900.0);
                    return mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.90, 0.76), step(0.8, fract(n * 211.0))) * glow * smoothstep(0.05, 0.34, dir.y) * 0.42;
                }

                void main() {
                    vec3 dir = normalize(vFar.xyz / vFar.w - uEye);
                    float u = around(dir.xz), away = length(dir.xz) + 1e-5, side = dot(dir.xz, MOON_SIDE.xz) / away, halo = dot(dir, MOON);
                    vec3 color = skyBand(u, side, away, dir.y, 0.0);
                    if (dir.y > 0.05) color += stars(dir);

                    // La luna: un disco appena velato, con le sue macchie, dentro l'alone fotografato.
                    if (halo > 0.9998) {
                        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), MOON)), up = cross(MOON, right);
                        vec2 m = vec2(dot(dir, right), dot(dir, up)) / 0.0090;
                        float seas = 0.5 + 0.5 * sin(m.x * 2.6 + sin(m.y * 3.1 + 0.7)) * sin(m.y * 2.2 - 1.1 + m.x);
                        color = mix(color, vec3(1.55, 1.30, 0.96) * mix(0.62, 1.0, seas) * mix(0.8, 1.0, smoothstep(-1.0, 0.8, m.y)), smoothstep(1.06, 0.94, length(m)));
                    }

                    float v = (acos(clamp(dir.y, -1.0, 1.0)) / 3.1415927 - ${tr.toFixed(3)}) / ${.07500000000000001.toFixed(3)};
                    if (v > 0.002 && v < 0.998) {
                        vec4 coast = textureLod(uCoast, vec2(u, 1.0 - v), uCoastLod);
                        vec3 near = bright(coast.rgb);
                        // L'aria sopra il mare fa tremare appena le luci.
                        near *= 1.0 + 0.10 * smoothstep(0.15, 0.9, near.r) * sin(uTime * 3.1 + floor(u * 2600.0) * 1.7) * sin(uTime * 1.3 + floor(u * 900.0));
                        // Il cielo fotografato dietro i palazzi si smorza come il resto, le luci no.
                        near *= mix(calm(side, halo), 1.0, smoothstep(0.06, 0.40, near.r));
                        color = mix(color, near, coast.a);
                    }
                    if (dir.y < 0.0055) {
                        // Foschia sul filo dell'orizzonte, come sul mare: le due metà si toccano senza riga.
                        color = mix(color, skyBand(u, side, away, 0.012 * away, 1.5) * 0.5, smoothstep(0.0055, 0.0, dir.y) * 0.8);
                        // Sotto l'orizzonte c'è l'acqua profonda: si vede solo quando lo scafo è trasparente.
                        color = mix(color, vec3(0.0016, 0.0058, 0.0125) * (1.0 + 2.0 * dir.y), smoothstep(-0.004, -0.02, dir.y));
                    }
                    gl_FragColor = vec4(shown(color, 1.0 / 120.0), 1.0);
                }`});this.mesh=new V(t,n),this.mesh.frustumCulled=!1,this.mesh.onBeforeRender=(e,t,r)=>{let{uInverse:i,uEye:a}=n.uniforms;i.value.multiplyMatrices(r.matrixWorld,r.projectionMatrixInverse),a.value.setFromMatrixPosition(r.matrixWorld)}}async load(){let[e,t]=await Promise.all([`luce-mare`,this.file].map(e=>y(`${er}cielo/${e}.webp`,!0)));return e.wrapS=t.wrapS=Q,this.uniforms.uSky.value=e,this.mesh.material.uniforms.uCoast.value=t,[e,t]}setScale(e,t){let n=Math.log2(this.width/360/(e/t));this.mesh.material.uniforms.uCoastLod.value=Math.max(n,z.clamp(-n*1.6,0,.8))}dispose(){this.uniforms.uSky.value?.dispose(),this.mesh.material.uniforms.uCoast.value?.dispose(),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},ar={min:[-5.3,-.05,-1.6],max:[5.4,2.6,1.6]},or=`
    uniform mat4 uMirror;
    varying vec4 vMirror;
    varying vec3 vWorld;
    void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vMirror = uMirror * world;
        gl_Position = projectionMatrix * viewMatrix * world;
    }`,g=e=>`mat2(${[Math.cos(e),-Math.sin(e),Math.sin(e),Math.cos(e)].map(e=>e.toFixed(6)).join(`, `)})`,I=(e,t)=>`
    ${L}
    ${R}
    uniform sampler2D uWaves, uReflection;
    uniform float uTime, uOpacity, uGlow, uGlowPower, uWake, uBoat, uBlur;
    uniform vec2 uCrop;
    uniform vec3 uGlowColor;
    varying vec4 vMirror;
    varying vec3 vWorld;

    // Quattro trame girate e di passo diverso, più una fine: insieme non si ripetono mai a vista.
    const mat2 T1 = ${g(.7)}, T2 = ${g(-.5)}, T3 = ${g(1.9)}, T4 = ${g(2.6)};
    vec3 sea(vec2 p, vec2 fine, float near) {
        vec3 a = texture2D(uWaves, p * 0.052 + vec2(0.0070, 0.0042) * uTime).xyz;
        vec3 b = texture2D(uWaves, T1 * p * 0.131 + vec2(-0.0105, 0.0120) * uTime).xyz;
        vec3 c = texture2D(uWaves, T2 * p * 0.37 + vec2(0.0290, -0.0170) * uTime).xyz;
        vec3 d = texture2D(uWaves, T3 * p * 0.0163 - vec2(0.0021, 0.0017) * uTime).xyz;
        return vec3(a.xy * 0.26 + b.xy * T1 * 0.30 + c.xy * T2 * 0.32 + d.xy * T3 * 0.20 + fine * T4 * 0.24 * near, a.z * 0.45 + b.z * 0.25 + d.z * 0.6);
    }

    void main() {
        vec3 toEye = cameraPosition - vWorld;
        float reach = length(toEye);
        vec3 V = toEye / reach;

        // Quanto mare copre un pixel, in metri: da lì in giù le onde non si disegnano, diventano ruvidità.
        float rough = clamp(fwidth(vWorld.x) + fwidth(vWorld.z), 0.0, 6.0);
        vec2 fine = texture2D(uWaves, T4 * vWorld.xz * 0.93 + vec2(0.052, 0.034) * uTime).xy;
        vec3 wave = sea(vWorld.xz, fine, 1.0 - smoothstep(0.02, 0.25, rough));
        vec2 s = wave.xy * 0.44, churn = vec2(0.0);
        float foam = 0.0;
        if (uWake > 0.002) {
            vec2 stern = vWorld.xz - vec2(-4.9, 0.0);
            float jet = uWake * smoothstep(0.4, -0.3, stern.x) * exp(-abs(stern.y) / max(0.40 - stern.x * 0.10, 0.05)) * exp(stern.x * 0.16);
            churn = texture2D(uWaves, vWorld.xz * 0.55 + vec2(uTime * 0.35, 0.0)).xy * jet;
            foam = clamp(jet * (0.45 + churn.x * 2.2 + churn.y * 1.4), 0.0, 0.85);
            s += churn * 1.6;
        }
        vec3 N = normalize(vec3(-s.x, 1.0, -s.y));

        float sigma = 0.045 + 0.085 * smoothstep(0.0, 2.5, rough);
        float facing = max(dot(N, V), 0.0);
        float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.69 * sigma)) / (1.0 + 22.7 * pow(sigma, 1.5));

        // Le luci della costa si allungano sull'acqua: ogni punto ne raccoglie una colonna, non un punto solo.
        vec3 R = reflect(-V, N);
        float away = length(R.xz) + 1e-5, u = around(R.xz), toMoon = dot(R.xz, MOON_SIDE.xz) / away;
        float spread = 0.020 + 0.075 * smoothstep(0.0, 1.2, rough), lod = 1.0 + 1.5 * smoothstep(0.0, 2.0, rough);
        vec4 mirrored = vec4(0.0);
        for (int i = 0; i < ${e}; i++) {
            float k = float(i) * ${(4/(e-1)).toFixed(3)} - 2.0, weight = 1.0 - 0.18 * abs(k);
            mirrored += vec4(skyBand(u, toMoon, away, abs(R.y + k * spread) + 0.006, lod${e<5?` + 0.7`:``}), 1.0) * weight;
        }
        vec3 mirror = mirrored.rgb / mirrored.a * (1.0 - 0.62 * smoothstep(0.03, -0.16, R.y));
        // L'alone della luna, riflesso da tutte le onde, schiarirebbe mezzo mare: resta solo un velo.
        mirror *= 1.0 - 0.60 * smoothstep(0.80, 0.985, toMoon);

        // Più lontano dallo scafo il riflesso si sfalda. Più letture lungo la verticale: i bordi restano morbidi.
        vec4 boat = vec4(0.0);
        vec2 uv = vMirror.xy / vMirror.w + N.xz * vec2(0.055, 0.115) * clamp(11.0 / reach, 0.15, 1.4) * uCrop;
        if (uBoat > 0.0 && abs(uv.x - 0.5) < 0.55 && abs(uv.y - 0.5) < 0.55) {
            float loose = smoothstep(0.7, 5.0, abs(vWorld.z)), blur = max(uBlur + 1.0 + 1.6 * loose, 0.0);
            vec2 step_ = vec2(0.0, 0.006 + 0.010 * loose) * uCrop;
            ${t===1?`boat = textureLod(uReflection, uv, blur + 0.6) * uBoat;`:`boat = (textureLod(uReflection, uv, blur) + textureLod(uReflection, uv + step_, blur) + textureLod(uReflection, uv - step_, blur)) / 3.0 * uBoat;`}
            mirror = mix(mirror, boat.rgb / max(boat.a, 0.001) * mix(0.85, 0.55, loose), boat.a * mix(0.94, 0.40, loose));
        }

        vec3 color = mix(mix(vec3(0.0010, 0.0036, 0.0085), vec3(0.0026, 0.0092, 0.0180), smoothstep(-0.55, 1.1, wave.z)), mirror, clamp(fresnel, 0.0, 1.0));

        // La scia della luna.
        if (toMoon > 0.6) {
            vec3 S = reflect(-V, normalize(vec3(-(s.x + fine.x * 0.22), 1.0, -(s.y + fine.y * 0.22))));
            color += pow(max(dot(S, MOON), 0.0), mix(320.0, 90.0, smoothstep(0.0, 2.0, rough))) * vec3(1.15, 0.86, 0.52) * 0.16 * (1.0 - boat.a);
        }

        if (reach < 60.0) {
            // Sotto le fiancate l'acqua è in ombra: è quello che appoggia la barca sul mare.
            float half_ = 1.46 * sqrt(max(1.0 - pow(max(vWorld.x - 0.6, 0.0) / 4.1, 2.0), 0.0));
            float gap = max(max(abs(vWorld.z) - half_, max(-4.75 - vWorld.x, vWorld.x - 4.7)), 0.0);
            color *= 1.0 - 0.82 * exp(-gap * 4.2) * uBoat;

            // Schiuma dietro la poppa.
            color = mix(color, vec3(0.09, 0.12, 0.16) + uGlowColor * uGlow * 0.10, foam);

            // Fari subacquei: la luce si allarga nell'acqua attorno alla poppa e sotto le fiancate, e le onde la spezzano in fili chiari.
            vec2 aft = (vWorld.xz - vec2(-4.7, 0.0)) * vec2(0.62, 0.56), along = (vWorld.xz - vec2(-0.8, 0.0)) * vec2(0.23, 0.62);
            float glow = (exp(-dot(aft, aft) * 0.85) * 1.15 + exp(-dot(along, along) * 1.45) * 0.50) * uGlow;
            if (glow > 0.002) {
                float fuzzy = max(log2(rough * 60.0), 0.0);
                float ca = textureLod(uWaves, vWorld.xz * 0.21 + s * 0.05 + vec2(0.020, 0.013) * uTime, fuzzy).z, cb = textureLod(uWaves, vWorld.xz * 0.27 - vec2(0.016, 0.021) * uTime, fuzzy).z;
                glow *= max(0.58 + (s.x + s.y) * 0.8 + 0.34 * pow(1.0 - clamp(abs(ca - cb) * 1.05, 0.0, 1.0), 2.5), 0.0);
                // L'acqua si mangia prima il rosso, poi il verde: allontanandosi dalla barca ogni colore va verso il blu.
                float far = min(length(vWorld.xz - vec2(-4.7, 0.0)), gap * 1.6);
                color += mix(uGlowColor * uGlowColor, uGlowColor, 0.25) * exp(-far * vec3(0.42, 0.11, 0.05)) * glow * uGlowPower * (1.0 - fresnel) * 0.95;
            }
        }

        // Foschia: all'orizzonte il mare prende il colore del cielo.
        if (reach > 180.0) color = mix(color, skyAt(vec3(-V.x, 0.012, -V.z), 1.5) * 0.5, smoothstep(180.0, 2200.0, reach) * 0.85);

        // Con lo scafo trasparente l'acqua si apre solo attorno alla barca. La schiuma resta.
        gl_FragColor = vec4(shown(color, 1.0 / 160.0), max(mix(uOpacity, 1.0, smoothstep(6.0, 10.0, length(vWorld.xz * vec2(0.8, 1.0)))), foam));
    }`,sr=class{mesh;uniforms;waves;target;mirror=new o;constructor(e,t){let n=t?512:1024;this.waves=new ct(512,512,{type:a,depthBuffer:!1,generateMipmaps:!0,anisotropy:t?2:8,wrapS:Q,wrapT:Q,minFilter:l}),this.target=new ct(n,n/2,{type:a,samples:t?0:2,generateMipmaps:!0,minFilter:l}),this.uniforms={...e.uniforms,uWaves:{value:this.waves.texture},uReflection:{value:this.target.texture},uMirror:{value:new B},uCrop:{value:new v(1,1)},uBlur:{value:0},uOpacity:{value:1},uGlow:{value:0},uGlowPower:{value:1},uWake:{value:0},uBoat:{value:1},uGlowColor:{value:new A(`#4aa8ff`)}},this.mesh=new V(new c(9e3,9e3).rotateX(-Math.PI/2),new C({uniforms:this.uniforms,vertexShader:or,fragmentShader:t?I(3,1):I(5,3),toneMapped:!1,blendSrc:204,blendDst:205})),this.mesh.frustumCulled=!1,this.mesh.renderOrder=2,this.setOpacity(1)}drawWaves(e){{let t=this.waves,n=11,r=()=>(n=n*16807%0x7fffffff)/0x7fffffff,a=[];for(let e=0;e<90;e++){let e=2+44*r()**2.1,t=(r()+r()+r()-1.5)*1.25+.5,n=Math.round(e*Math.cos(t)),i=Math.round(e*Math.sin(t)),o=Math.hypot(n,i);o&&a.push(new h(n,i,1/o**1.35,r()))}let o=new c(2,2),s=new C({uniforms:{uList:{value:a}},depthTest:!1,toneMapped:!1,vertexShader:`void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`
            uniform vec4 uList[${a.length}];
            void main() {
                vec2 at = floor(gl_FragCoord.xy) / ${t.width}.0;
                vec3 sum = vec3(0.0);
                for (int i = 0; i < ${a.length}; i++) {
                    vec4 wave = uList[i];
                    float t = 6.2831853 * fract(dot(wave.xy, at) + wave.w);
                    sum += vec3(wave.xy * cos(t), sin(t)) * wave.z;
                }
                gl_FragColor = vec4(sum * vec3(0.16, 0.16, 0.6), 1.0);
            }`}),l=new V(o,s);l.frustumCulled=!1,e.setRenderTarget(t),e.render(l,new i),e.setRenderTarget(null),o.dispose(),s.dispose()}}setGlow(e){let{r:t,g:n,b:r}=this.uniforms.uGlowColor.value.set(e);this.uniforms.uGlowPower.value=Math.min(1,.38/(.2126*t+.7152*n+.0722*r))}setOpacity(e){let t=e<.995;this.uniforms.uOpacity.value=t?e:1,this.mesh.material.setValues({blending:t?5:0,depthWrite:!t})}reflect(e,t,n,r){let{mirror:i,uniforms:a,target:o}=this,s=n.matrixWorld.elements;i.position.set(s[12],-s[13],s[14]),i.up.set(s[4],-s[5],s[6]),i.lookAt(new x(-s[8],s[9],-s[10]).add(i.position)),i.updateMatrixWorld();let c=this.frame(new B().multiplyMatrices(n.projectionMatrix,i.matrixWorldInverse).multiply(r.matrixWorld));if(c.isEmpty())return;let l=c.getCenter(new v),u=a.uCrop.value;u.set(2,2).divide(c.getSize(new v)),i.projectionMatrix.makeScale(u.x,u.y,1).multiply(new B().makeTranslation(-l.x,-l.y,0)).multiply(n.projectionMatrix),i.projectionMatrixInverse.copy(i.projectionMatrix).invert(),a.uMirror.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(i.projectionMatrix).multiply(i.matrixWorldInverse),a.uBlur.value=Math.log2(u.x),e.setRenderTarget(o),e.clear(),e.render(t,i),e.setRenderTarget(null)}frame(e){let t=new S,n=new S(new v(-1,-1),new v(1,1)),r=new h;for(let i=0;i<8;i++){if(r.set(...[0,1,2].map(e=>ar[i>>e&1?`max`:`min`][e]),1).applyMatrix4(e),r.w<.3)return n;t.expandByPoint(new v(r.x/r.w,r.y/r.w))}return t.expandByScalar(.08).intersect(n)}dispose(){this.target.dispose(),this.waves.dispose(),this.mesh.geometry.dispose(),this.mesh.material.dispose()}},_=`/yachtsvoiliers/`,{damp:H,smoothstep:U,clamp:cr,degToRad:lr,radToDeg:ur}=z,W={motore:[`motore`,`piede`,`elica`],ancora:[`ancora`,`musone`],telecamere:[`telecamera`],sentina:[`pompa`],batteria:[`batteria`]},dr={luci:[-2.2,1.05,-1],motore:[-3.4,.3,-.2],ancora:[4.9,1.45,-.085],telecamere:[-1.5,2.36,-.44],sentina:[-2,-.05,-.05],batteria:[-2.72,.2,-.56]},ei=new Set([`motore`,`sentina`,`batteria`]),G=new Set([`motore`,`piede`,`elica`,`batteria`,`pompa`,`centralina`,`acqua_sentina`]),ti=new Set([`telecamera`,`logo`,`verricello`]),K=new v(5.055,1.337),ni=new v(4.8025,1.345),ri=new v(4.3,1.322),q=-.085,ii=.03,J=130,ai=new A(`#2f80ff`),oi=new A(`#19c8ff`),si=new A(`#c3d2e6`),Y=[{at:[-1.55,2.02,-.42],power:2.6,reach:5,decay:1.7,color:new A(`#ffd9a8`)},{at:[-1.55,2.02,.42],power:2.6,reach:5,decay:1.7,color:new A(`#ffd9a8`)},{at:[-2,.75,0],power:.9,reach:4,decay:1.7},{at:[-4.75,.35,0],power:1.3,reach:3.2,decay:1.7}],X={at:new x(-3,1.6,-1.9),power:7,reach:7,decay:1.2},ci=[-1.62,2.3,-.44],li=class{lite;group=new P;pieces=new Map;paint;chain;link;textures=[];beam=function(){let e=[[.34,.21],[-.34,.21],[-.34,-.21],[.34,-.21]].map(([e,t])=>[-3.2,t*3.2,e*3.2]),t=new T().setFromPoints(e.flatMap((t,n)=>[[0,0,0],t,e[(n+1)%4]]).map(e=>new x(...e))),n=new C({uniforms:{uAlpha:{value:0}},transparent:!0,depthWrite:!1,toneMapped:!1,side:2,blending:2,vertexShader:`varying float vFar; void main(){ vFar = -position.x / ${3.2.toFixed(2)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`uniform float uAlpha; varying float vFar; void main(){ gl_FragColor = vec4(0.42, 0.75, 1.0, uAlpha * pow(1.0 - vFar, 1.6)); }`}),r=new V(t,n);return r.rotation.z=.5,r.layers.set(2),r.renderOrder=6,r}();bubbles;chainLight={value:0};selected=null;lightsGoal=0;lightColor=new A(`#4aa8ff`);trimGoal=0;anchorGoal=0;engine=!1;panGoal=0;bilgeGoal=.1;lights=0;eye=new x;ghost=0;spin=0;moved=!0;trim=0;anchor=0;pan=0;bilge=.1;constructor(e){this.lite=e}async load(e){let t=this.lite?`-piccola`:``,[n,r,i,a]=await Promise.all([tt.open(`${_}modelli/barca.yv`,4e-4),y(`${_}modelli/occlusione${t}.webp`),y(`${_}modelli/luci${t}.webp`),dn(`${_}logo.svg`)]);for(let e of[r,i])e.channel=1,e.format=ie;let o=le();[k.uLeds.value,k.uLogo.value,k.uPlotter.value,k.uDials.value]=[i,a,M(1024,524,e=>{e.fillStyle=`#071426`,e.fillRect(0,0,1024,524),e.save(),e.beginPath(),e.rect(0,0,560,524),e.clip(),e.fillStyle=`#0c2a4d`,e.fillRect(0,0,560,524);let t=(t,n)=>{e.fillStyle=n,e.beginPath(),e.moveTo(-10,-10),e.lineTo(250+t,-10),e.bezierCurveTo(200+t,90,330+t,130,250+t,220),e.bezierCurveTo(190+t,300,110+t,280,120+t,380),e.bezierCurveTo(126+t,450,60+t,470,40+t,540),e.lineTo(-10,540),e.fill()};t(150,`#12386360`),t(96,`#17477c80`),t(48,`#1f5c9c90`),t(0,`#d9c89a`),e.strokeStyle=`#ffffff`,e.setLineDash([10,10]),e.lineWidth=4,e.beginPath(),e.moveTo(410,470),e.bezierCurveTo(450,360,380,260,440,80),e.stroke(),e.setLineDash([]),e.fillStyle=`#ff5a36`,e.beginPath(),e.moveTo(410,420),e.lineTo(430,476),e.lineTo(410,462),e.lineTo(390,476),e.fill(),e.restore(),p(e,690,170,98,.62,`18.4`,`kn`),p(e,902,170,98,.48,`3200`,`rpm`),e.fillStyle=`#10243f`;for(let t=0;t<3;t++)e.fillRect(590+t*142,340,128,138);e.textAlign=`center`,[[`8.6`,`m`],[`12.7`,`V`],[`64`,`%`]].forEach(([t,n],r)=>{e.fillStyle=`#ffffff`,e.font=`600 44px ${d}`,e.fillText(t,654+r*142,414),e.fillStyle=`#8fa9cc`,e.font=`500 24px ${d}`,e.fillText(n,654+r*142,452)})}),function(){let e=[[`rpm`,`x1000`,.12],[`kn`,``,.04],[`trim`,``,.3],[`V`,``,.62],[`fuel`,``,.78],[`temp`,`°C`,.4],[`oil`,`bar`,.46]];return M(1792,256,t=>{t.fillStyle=`#05070a`,t.fillRect(0,0,1792,256),t.textAlign=`center`,e.forEach(([e,n,r],i)=>{let a=(i+.5)*256,o=102.4,s=Math.PI*.75,c=Math.PI*1.5;for(let e=0;e<=30;e++){let n=s+c*e/30,r=e%5==0;t.strokeStyle=e>26?`#ff5a48`:`#cfe2ff`,t.lineWidth=r?5:2.4,t.beginPath(),t.moveTo(a+Math.cos(n)*o,128+Math.sin(n)*o),t.lineTo(a+Math.cos(n)*o*(r?.82:.9),128+Math.sin(n)*o*(r?.82:.9)),t.stroke()}t.fillStyle=`#cfe2ff`,t.font=`600 30.72px ${d}`,t.fillText(e,a,191.488),t.font=`500 19.2px ${d}`,t.fillText(n,a,216.06400000000002);let l=s+c*r;t.strokeStyle=`#ff4a38`,t.lineWidth=7,t.lineCap=`round`,t.beginPath(),t.moveTo(a-Math.cos(l)*o*.16,128-Math.sin(l)*o*.16),t.lineTo(a+Math.cos(l)*o*.8,128+Math.sin(l)*o*.8),t.stroke(),t.lineCap=`butt`,t.fillStyle=`#11161d`,t.beginPath(),t.arc(a,128,o*.13,0,7),t.fill()})})}()],await o(),this.textures.push(r,i,a,k.uPlotter.value,k.uDials.value);for(let t of this.textures)t.anisotropy=e;this.paint=new ln(r,this.lite),this.textures.push(...Object.values(this.paint.textures)),await o();for(let{nome:e,perno:t,corpi:r}of n.index){let i=G.has(e),a=e===`vetri`,s={uGhost:e===`guscio`||a?k.uGhost:{value:+!!i},uMark:{value:0},uMarkLight:{value:0},uMarkColor:{value:i?si:ai},uShade:{value:Number(!i&&e!==`verricello`)}},c=new V(n.geometry(r,f),this.paint.make(s));c.position.set(...t),c.castShadow=!i&&!a&&e!==`logo`,c.receiveShadow=!i&&!a;let l=Object.keys(W).find(t=>W[t].includes(e))??null;this.pieces.set(e,{id:e,mesh:c,part:l,light:0,...s}),(e===`elica`?this.pieces.get(`piede`).mesh:this.group).add(c),await o()}let s=this.mesh(`logo`);s.material.setValues({...j,polygonOffset:!0,polygonOffsetFactor:-2}),s.renderOrder=1,this.mesh(`telecamera`).add(this.beam),this.beam.position.set(...ci).sub(this.mesh(`telecamera`).position),this.mesh(`vetri`).material.setValues(j),this.mesh(`vetri`).renderOrder=5,this.mesh(`acqua_sentina`).material.setValues(j),this.mesh(`acqua_sentina`).renderOrder=5;let c=this.mesh(`piede`),l=this.mesh(`elica`).position;this.bubbles=new un(-c.position.y-l.y),this.bubbles.position.copy(l),c.add(this.bubbles),this.addChain()}dispose(){for(let{mesh:e}of this.pieces.values())e.geometry.dispose(),e.material.dispose();this.chain?.geometry.dispose(),this.bubbles?.dispose(),this.beam.geometry.dispose(),this.beam.material.dispose();for(let e of this.textures)e.dispose()}mesh(e){return this.pieces.get(e).mesh}addChain(){let e=new rt(.0145,.0044,4,9).scale(1.45,1,1),t=e.attributes.position.count,n=e.index.count;this.link={position:e.attributes.position,normal:e.attributes.normal,size:t};let r=new T;r.setAttribute(`position`,new w(new Float32Array(J*t*3),3)),r.setAttribute(`normal`,new w(new Float32Array(J*t*3),3)),r.setAttribute(`role`,new w(new Uint8Array(J*t).fill(f(`catena`)),1)),r.setIndex(new w(Uint16Array.from({length:J*n},(r,i)=>e.index.getX(i%n)+Math.floor(i/n)*t),1));let{uMark:i,uMarkColor:a}=this.pieces.get(`ancora`);this.chain=new V(r,this.paint.make({uMark:i,uMarkColor:a,uMarkLight:this.chainLight,uGhost:{value:0},uShade:{value:0}})),this.chain.frustumCulled=!1,this.group.add(this.chain),this.layChain()}placeOnboardCamera(e){let t=this.pan*.9,n=new x(...ci),r=new x(n.x-Math.cos(t)*3,.55,n.z-Math.sin(t)*3+.3);e.position.copy(this.group.localToWorld(n)),e.lookAt(this.group.localToWorld(r)),e.updateMatrixWorld()}update(e,t,n){let r=()=>this.ghost+this.lights+this.trim+this.anchor+this.pan+this.bilge+this.spin,i=r(),a=this.anchor+this.pan,o=+!!ei.has(this.selected),s=(t,n,r)=>{let i=H(t,n,r,e);return Math.abs(i-n)<.0015?n:i};this.ghost=n?s(this.ghost,o,3.6):o,this.lights=s(this.lights,this.lightsGoal,4.5),this.trim=s(this.trim,this.trimGoal,3),this.pan=s(this.pan,this.panGoal,5),this.bilge=s(this.bilge,this.bilgeGoal,8),this.spin=s(this.spin,+!!this.engine,1.8);let c=s(this.anchor,this.anchorGoal,this.anchorGoal>this.anchor?1.2:1.6);c!==this.anchor&&(this.anchor=c,this.layChain()),k.uGlowColor.value.lerp(this.lightColor,1-Math.exp(-6*e)),n&&(this.group.position.y=Math.sin(t*.9)*.018+Math.sin(t*.53+1)*.014,this.group.rotation.x=Math.sin(t*.62)*.011,this.group.rotation.z=Math.sin(t*.48+.6)*.005+this.spin*.003),this.group.updateMatrixWorld(),k.uTime.value=t,k.uGlow.value=this.lights,k.uGhost.value=this.ghost,this.light();for(let n of this.pieces.values())this.show(n,e,t);this.beam.material.uniforms.uAlpha.value=this.pieces.get(`telecamera`).light*.34,this.beam.visible=this.pieces.get(`telecamera`).light>.01,this.chainLight.value=this.pieces.get(`ancora`).light*.8,this.bubbles.power=this.spin*this.ghost,this.mesh(`motore`).position.y=this.spin*.0022*Math.sin(t*61),this.mesh(`piede`).rotation.z=-this.trim*.62,this.mesh(`telecamera`).rotation.y=-this.pan*.9;let l=this.mesh(`acqua_sentina`),u=-.27+this.bilge*.2;return l.position.y=u,l.scale.z=Math.min(1,(u+.31)/.26),l.rotation.x=-this.group.rotation.x,this.moved||=this.anchor+this.pan!==a,r()!==i}light(){let e=new x;Y.forEach(({at:t,power:n,reach:r,decay:i,color:a},o)=>{k.uLampAt.value[o].set(...this.group.localToWorld(e.set(...t)).toArray(),r);let{r:s,g:c,b:l}=a??k.uGlowColor.value,u=n*this.lights;k.uLampColor.value[o].set(s*u,c*u,l*u,i)});let t=X.power*U(this.ghost,.72,.99);k.uLampAt.value[Y.length].set(...this.group.localToWorld(e.copy(X.at)).toArray(),X.reach),k.uLampColor.value[Y.length].set(t,t,t,X.decay);let n=this.group.worldToLocal(e.copy(this.eye)),r=ur(Math.atan2(-n.z,n.x)),i=e=>this.anchorGoal?0:U(e,-8,0)*(1-U(e,108,118));k.uVia.value.set(i(r),i(-r),1)}show(e,t,n){let{id:r,mesh:i,part:a,uGhost:o,uMark:s,uMarkLight:c,uMarkColor:l}=e,u=this.ghost>0;e.light=H(e.light,+(a!==null&&a===this.selected),6,t);let{light:N}=e;if(r===`acqua_sentina`)i.visible=u,l.value=oi,s.value=.75*U(this.bilge,.16,.34);else if(G.has(r)){let e=N>.5;i.visible=u,o.value=1-N,s.value=N*.3,c.value=N*(.05+(a===`motore`?this.spin*(.42+.2*Math.sin(n*7)):0)),i.material.setValues(e?F:j),i.renderOrder=e?0:4}else ti.has(r)&&(i.visible=!u),r===`guscio`&&(i.material.setValues(u?j:F),i.renderOrder=u?4:0),s.value=N*.18,c.value=N*.06}layChain(){let e=Math.min(1,this.anchor/.16),t=Math.max(0,(this.anchor-.1)/.9)*2.4,n=new v().lerpVectors(ni,K,e);n.y-=t,n.x+=Math.min(.03,t);let r=this.mesh(`ancora`);r.position.set(n.x,n.y,q),r.rotation.z=lr(-90)*U(this.anchor,.05,.24),this.mesh(`verricello`).rotation.y=this.anchor*42;let i=[ri,e<1?n:K.clone().setX(K.x+.01),n],{position:a,normal:o}=this.chain.geometry.attributes,{link:s}=this,c=new B,l=new x,u=new re,O=new x(1,1,1),P=new x,Q=0;for(let e=0;e<i.length-1;e++){let t=i[e],n=i[e+1],r=t.distanceTo(n),ee=Math.atan2(n.y-t.y,n.x-t.x);for(let e=0;e<r&&Q<J;e+=ii,Q++){l.set(t.x+(n.x-t.x)*e/r,t.y+(n.y-t.y)*e/r,q),c.compose(l,u.setFromEuler(new N(Q%2?Math.PI/2:0,0,ee,`ZYX`)),O);for(let e=0;e<s.size;e++)P.fromBufferAttribute(s.position,e).applyMatrix4(c).toArray(a.array,(Q*s.size+e)*3),P.fromBufferAttribute(s.normal,e).transformDirection(c).toArray(o.array,(Q*s.size+e)*3)}}a.needsUpdate=o.needsUpdate=!0,this.chain.geometry.setDrawRange(0,cr(Q,0,J)*this.chain.geometry.index.count/J)}},ui={luci:[[-.42,.62,.62],[-.55,.3,.8],[-.75,.62,.95],[-1.1,.86,.99],[-1.9,.86,.98]],motore:[[-.42,.62,.62],[-.62,.02,.4],[-1.6,-.06,.22],[-2.6,.02,.14],[-3.08,.12,.06]],ancora:[[-.42,.62,.62],[.1,.52,.55],[1.6,.62,.35],[3,.92,.1],[4,1.2,-.06],[4.3,1.33,-.085]],telecamere:[[-.42,.62,.62],[-.7,.66,.96],[-1.05,1.25,1.02],[-1.32,1.95,.9],[-1.42,2.17,.35],[-1.5,2.2,-.44]],sentina:[[-.42,.62,.62],[-.55,.08,.42],[-1.1,-.1,.16],[-1.8,-.1,.04],[-2.05,-.12,0]],batteria:[[-.42,.62,.62],[-.62,.04,.4],[-1.5,-.02,.05],[-2.3,.04,-.36],[-2.68,.18,-.5]]},di=`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,ea=`
    uniform float uDraw, uTime, uAlpha, uLength;
    varying vec2 vUv;
    void main() {
        if (vUv.x > uDraw) discard;
        float run = fract(vUv.x * uLength * 0.55 - uTime * 0.75);
        float pulse = smoothstep(0.72, 0.99, run);
        float head = smoothstep(0.05, 0.0, uDraw - vUv.x) * step(uDraw, 0.995);
        vec3 color = mix(vec3(0.10, 0.30, 0.92), vec3(0.72, 0.88, 1.0), max(pulse, head));
        gl_FragColor = vec4(color, uAlpha * (0.55 + 0.45 * max(pulse, head)));
    }`,ta=class{mesh;constructor(e,t){let n=new C({uniforms:{uDraw:{value:0},uTime:{value:0},uAlpha:{value:0},uLength:{value:e.getLength()}},transparent:!0,depthWrite:!1,toneMapped:!1,vertexShader:di,fragmentShader:ea});this.mesh=new V(new it(e,96,t,6),n),this.mesh.layers.set(2),this.mesh.renderOrder=6,this.mesh.visible=!1}show(e,t,n){let{uniforms:r}=this.mesh.material;r.uAlpha.value=e,r.uTime.value=t,r.uDraw.value=n,this.mesh.visible=e>.01}dispose(){this.mesh.geometry.dispose(),this.mesh.material.dispose()}},na=class{group=new P;items=Object.keys(ui).map(e=>({id:e,alpha:0,draw:0,wire:new ta(new O(ui[e].map(e=>new x(...e)),!1,`centripetal`),.0115)}));selected=null;lights=!1;engine=!1;constructor(){this.group.add(...this.items.map(({wire:e})=>e.mesh))}update(e,t){let n=!1;for(let r of this.items){let{id:i}=r,a=this.selected===`batteria`,o=i===this.selected||a&&(i===`luci`&&this.lights||i===`motore`&&this.engine),s=a&&(i===`motore`||i===`batteria`&&!this.engine);r.alpha=z.damp(r.alpha,+!!o,6,e),r.draw=o?Math.min(1,r.draw+e*1.15):r.alpha<.03?0:r.draw,r.wire.show(r.alpha,s?-t:t,r.draw),n||=o?r.draw<1:r.alpha>.01}return n}dispose(){for(let{wire:e}of this.items)e.dispose()}},ra=1.62,ia=.9,r=(e,t,n,r,i)=>({target:e,turn:t,lift:n,distance:r,shift:i}),oa={luci:{wide:r([-.5,.7,0],139,18,15.4,[.15,.02]),tall:r([-.4,.7,0],140,19,17.5,[0,.06])},motore:{wide:r([-3.5,.05,0],122,12,6.3,[.15,.02]),tall:r([-3.5,.1,0],126,12,8,[0,.03])},ancora:{wide:r([3.9,.55,0],30,10,8,[.15,.02]),tall:r([4.4,.5,0],38,10,7.6,[0,.05])},telecamere:{wide:r([-1.3,1.5,0],150,15,8.6,[.16,0]),tall:r([-1.5,1.4,0],146,14,9.6,[0,.12])},sentina:{wide:r([-2.3,.05,0],101,15,7.8,[.16,.05]),tall:r([-2.1,.1,0],101,14,9.2,[0,.05])},batteria:{wide:r([-2.2,.25,0],136,19,8.2,[.15,0]),tall:r([-2.3,.2,0],118,16,8,[0,.05])}},{damp:Z,clamp:b,degToRad:sa,smoothstep:ca}=z,$={width:480,height:300},la=.55,ua=2.2,da=t.clone().setY(.5).applyAxisAngle(new x(0,1,0),1.25).normalize(),eo=class{canvas;ready;renderer;scene=new et;camera=new o(32,1,.25,9e3);onboard=new o(74,$.width/$.height,.05,6e3);boat;cables=new na;water;sky;moon=new u(`#cfdcf5`,.6);reduced=window.matchMedia(`(prefers-reduced-motion: reduce)`).matches;lite=window.matchMedia(`(pointer: coarse)`).matches;pace;part=`luci`;now=null;yaw=0;pitch=0;yawGoal=0;pitchGoal=0;pointer={x:0,y:0};wake=0;hotspots=new Map;written=new WeakMap;hotspotsFrom=0;monitor=null;monitorClock=0;time=0;loaded=!1;size={width:1,height:1};observer;constructor(e){this.canvas=e,this.renderer=new at({canvas:e,antialias:!0,powerPreference:`high-performance`}),this.renderer.outputColorSpace=ee,this.renderer.setClearColor(0,0),this.renderer.debug.checkShaderErrors=!1,this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=1,this.renderer.shadowMap.autoUpdate=!1,this.pace=new ue(this.lite?9e5:34e5,this.reduced?`stop`:this.lite?`half`:`full`,e=>this.step(e),()=>this.resize());let{capabilities:t}=this.renderer;this.boat=new li(this.lite),this.sky=new ir(Math.min(t.maxTextureSize,this.lite?8192:12288)),this.water=new sr(this.sky,this.lite),k.uRipple.value=this.water.waves.texture;for(let{mesh:e}of[this.sky,this.water])e.layers.set(1);this.camera.layers.enable(1),this.camera.layers.enable(2),this.onboard.layers.enable(1);let{moon:n}=this,r=new u(`#ffb877`,la);n.position.copy(da).multiplyScalar(13),r.position.copy(rr).multiplyScalar(13),n.castShadow=!0,n.shadow.mapSize.setScalar(this.lite?1024:2048),n.shadow.radius=3,n.shadow.normalBias=.025,Object.assign(n.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:3,far:24}),this.boat.group.add(n,n.target,this.cables.group),this.scene.environmentIntensity=ua,this.scene.add(r,this.sky.mesh,this.water.mesh,this.boat.group),this.observer=new ResizeObserver(()=>this.resize()),this.observer.observe(e),this.resize(),this.ready=Promise.all([de(`mare`),this.sky.load(),this.boat.load(Math.min(t.getMaxAnisotropy(),this.lite?4:16)),ae().then(()=>this.water.drawWaves(this.renderer))]).then(async([e,t])=>{this.scene.environment=e,await ce(this.renderer,this.scene,this.camera,[e,...t,...this.boat.textures]),this.loaded=!0,this.step(0),this.pace.start()}),window.addEventListener(`pointermove`,this.follow,{passive:!0})}dispose(){this.pace.dispose(),this.observer.disconnect(),window.removeEventListener(`pointermove`,this.follow),this.water.dispose(),this.sky.dispose(),this.boat.dispose(),this.cables.dispose(),this.scene.environment?.dispose(),nt(this.renderer)}show(e){e!==this.part&&(this.yawGoal=this.pitchGoal=0),this.part=this.boat.selected=this.cables.selected=e,this.pace.wake()}setControls(e){let{boat:t}=this;t.lightsGoal=+!!e.lights,t.lightColor.set(e.lightColor),this.cables.lights=e.lights,this.cables.engine=e.engine,this.water.setGlow(e.lightColor),t.engine=e.engine,t.trimGoal=e.trim,t.anchorGoal=+!!e.anchor,t.panGoal=e.cameraPan,t.bilgeGoal=e.bilge,this.pace.wake()}setHotspot(e,t){t?this.hotspots.set(e,t):this.hotspots.delete(e)}setHotspotEdge(e){this.hotspotsFrom=e,this.pace.wake()}setMonitor(e){this.monitor=null,e&&(Object.assign(e,$),this.monitor=e.getContext(`2d`))}setActive(e){this.pace.setActive(e)}drag(e,t){this.yawGoal+=e*.28,this.pitchGoal=b(this.pitchGoal+t*.16,-24,50),this.pace.wake()}follow=e=>{e.pointerType!==`mouse`||this.reduced||(this.pointer.x=e.clientX/window.innerWidth*2-1,this.pointer.y=e.clientY/window.innerHeight*2-1)};resize(){let e=this.canvas.clientWidth||1,t=this.canvas.clientHeight||1;Object.assign(this.size,{width:e,height:t}),this.renderer.setPixelRatio(this.pace.ratio(e,t)),this.renderer.setSize(e,t,!1),this.camera.aspect=e/t,this.loaded&&this.step(0)}goal(){let{aspect:e}=this.camera,t=e<1.2,n=oa[this.part][t?`tall`:`wide`];return{...n,distance:n.distance*(t?b(ia/e,.85,1.4):Math.max(1,ra/e))}}moveCamera(e){let{camera:t,size:{width:n,height:r}}=this,i=this.goal(),a=this.now??=structuredClone(i),o=this.reduced?40:2.7,s=a.turn+a.lift+a.distance+this.yaw+this.pitch,c=(t,n)=>Z(t,n,o,e);a.turn=c(a.turn,a.turn+z.euclideanModulo(i.turn-a.turn+180,360)-180),a.lift=c(a.lift,i.lift),a.distance=c(a.distance,i.distance),a.target=a.target.map((e,t)=>c(e,i.target[t])),a.shift=a.shift.map((e,t)=>c(e,i.shift[t])),this.yaw=Z(this.yaw,this.yawGoal,7,e),this.pitch=Z(this.pitch,this.pitchGoal,7,e);let l=sa(a.turn+this.yaw+this.pointer.x*2.2),u=sa(b(a.lift+this.pitch-this.pointer.y*1.1,2.5,82)),[N,O,P]=a.target;return t.position.set(N+a.distance*Math.cos(u)*Math.cos(l),O+a.distance*Math.sin(u),P-a.distance*Math.cos(u)*Math.sin(l)),t.lookAt(N,O,P),t.setViewOffset(n,r,-a.shift[0]*n,-a.shift[1]*r,n,r),t.updateMatrixWorld(),this.sky.setScale(r*this.renderer.getPixelRatio(),32),Math.abs(a.turn+a.lift+a.distance+this.yaw+this.pitch-s)>.002}placeHotspots(){let e=new x,t=st.filter(e=>this.hotspots.has(e)).map(t=>(this.boat.group.localToWorld(e.set(...dr[t])).project(this.camera),{element:this.hotspots.get(t),x:(e.x+1)/2*this.size.width,y:(1-e.y)/2*this.size.height}));for(let e=0;e<3;e++)t.forEach((e,n)=>t.slice(n+1).forEach(t=>{let n=t.x-e.x||1,r=t.y-e.y,i=Math.hypot(n,r),a=(48-i)/2;a<=0||(e.x-=n/i*a,e.y-=r/i*a,t.x+=n/i*a,t.y+=r/i*a)}));for(let{element:e,x:n,y:r}of t){let t=n<this.hotspotsFrom||r<76?`visibility: hidden`:`transform: translate(${n.toFixed(1)}px, ${r.toFixed(1)}px)`;this.written.get(e)!==t&&(e.style.cssText=t,this.written.set(e,t))}}shootMonitor(e){if(this.monitorClock+=e,!this.monitor||this.monitorClock<.08)return;this.monitorClock=0;let{renderer:t,water:{uniforms:n}}=this,r=t.getPixelRatio();this.boat.placeOnboardCamera(this.onboard);let i=Math.min($.width,this.canvas.width),a=Math.round(i*$.height/$.width),o=n.uBoat.value;n.uBoat.value=0,t.setViewport(0,0,i/r,a/r),t.setScissor(0,0,i/r,a/r),t.setScissorTest(!0),t.render(this.scene,this.onboard),t.setScissorTest(!1),t.setViewport(0,0,this.size.width,this.size.height),n.uBoat.value=o,this.monitor.drawImage(this.canvas,0,this.canvas.height-a,i,a,0,0,$.width,$.height)}step(e){let{boat:t,water:n,renderer:r,moon:i}=this;this.reduced||(this.time+=e),this.wake=Z(this.wake,t.engine?.22:0,1.6,e);let a=this.cables.update(e,this.time),o=this.moveCamera(e);t.eye.copy(this.camera.position);let s=t.update(e,this.time,!this.reduced);r.shadowMap.needsUpdate=t.moved,t.moved=!1,i.shadow.camera.up.set(0,1,0).transformDirection(t.group.matrixWorld),i.shadow.updateMatrices(i),this.sky.uniforms.uTime.value=this.time,n.uniforms.uGlow.value=t.lights,n.uniforms.uWake.value=this.wake;let c=1-.78*t.ghost,l=ca(c,.4,.9);return n.setOpacity(c),this.sky.mesh.renderOrder=t.ghost?1:3,n.uniforms.uBoat.value=l,l&&this.pace.beat(this.lite?2:1)&&(k.uFilm.value=0,n.reflect(r,this.scene,this.camera,t.group),k.uFilm.value=1),this.shootMonitor(e),r.render(this.scene,this.camera),this.placeHotspots(),a||o||s||t.engine&&t.ghost>0&&!this.reduced}};export{eo as BoatWorld};