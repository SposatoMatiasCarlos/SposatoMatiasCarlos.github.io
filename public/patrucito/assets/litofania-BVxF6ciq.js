import{t as e}from"./gl-CNd4YPzv.js";var t=78e4,n=`
precision highp float;
varying vec2 vUv;
uniform sampler2D uFoto; uniform vec2 uPasso; uniform vec2 uMisura; uniform float uAccesa; uniform vec2 uLuce;

float spessore(vec2 p){ vec4 t = texture2D(uFoto, p); return 1.0 - mix(t.r, t.g, 0.6); }

// il bianco si mangia prima il blu, poi il verde: le ombre vengono arancioni
vec3 accesa(float l){
  vec3 c = mix(vec3(0.118, 0.035, 0.024), vec3(0.35, 0.145, 0.05), smoothstep(0.0, 0.15, l));
  c = mix(c, vec3(0.75, 0.42, 0.17), smoothstep(0.08, 0.42, l));
  c = mix(c, vec3(0.965, 0.729, 0.455), smoothstep(0.34, 0.7, l));
  return mix(c, vec3(1.0, 0.961, 0.871), smoothstep(0.62, 1.0, l));
}

void main(){
  vec2 p = vUv;
  vec4 t = texture2D(uFoto, p);
  vec2 e = uPasso * 1.5;
  float gx = spessore(p + vec2(e.x, 0.0)) - spessore(p - vec2(e.x, 0.0));
  float gy = spessore(p + vec2(0.0, e.y)) - spessore(p - vec2(0.0, e.y));
  // gli strati, orizzontali: si vedono solo se c'è posto
  float righe = 190.0;
  float fine = smoothstep(2.2, 4.0, uMisura.y / righe);
  float strato = sin(p.y * righe * 6.2832);
  vec3 n = normalize(vec3(-gx * 3.7, -gy * 3.7 + strato * 0.04 * fine, 1.0));

  // spenta: luce radente
  vec3 luce = normalize(vec3(uLuce, 0.62));
  float d = max(dot(n, luce), 0.0) / luce.z;
  float cavo = (t.b - t.r) * 0.22; // i punti spessi sporgono, quelli sottili sono in un avvallamento
  float lucido = pow(max(dot(n, normalize(luce + vec3(0.0, 0.0, 1.0))), 0.0), 40.0);
  vec3 giorno = vec3(0.945, 0.93, 0.96) * (0.42 + 0.56 * pow(d, 0.85)) + cavo * 0.3 + lucido * 0.05;
  giorno *= mix(1.03, 0.94, vUv.y);

  // accesa: la lampada sta in basso, dietro
  float l = t.r * (0.9 + 0.16 * vUv.y) + strato * 0.012 * fine;
  vec3 notte = accesa(clamp(l, 0.0, 1.0)) + vec3(1.0, 0.5, 0.18) * t.b * t.b * 0.1;
  notte *= 0.94 + 0.1 * smoothstep(0.9, 0.2, distance(vUv, vec2(0.5, 0.6)));

  vec3 c = mix(giorno, giorno * vec3(0.05, 0.03, 0.06) + notte, uAccesa);
  gl_FragColor = vec4(c, 1.0);
}`;function r(e,t,n,r){let i=e;for(let e=0;e<2;e++){let e=new Float32Array(i.length);for(let a=0;a<n;a++){let n=0;for(let e=-r;e<=r;e++)n+=i[a*t+Math.min(t-1,Math.max(0,e))];for(let o=0;o<t;o++)e[a*t+o]=n/(2*r+1),n+=i[a*t+Math.min(t-1,o+r+1)]-i[a*t+Math.max(0,o-r)]}let a=new Float32Array(i.length);for(let i=0;i<t;i++){let o=0;for(let a=-r;a<=r;a++)o+=e[Math.min(n-1,Math.max(0,a))*t+i];for(let s=0;s<n;s++)a[s*t+i]=o/(2*r+1),o+=e[Math.min(n-1,s+r+1)*t+i]-e[Math.max(0,s-r)*t+i]}i=a}return i}function i(e,t,n,{x:r,y:i,zoom:a}){let o=Math.min(e,t*n)/a,s=o/n;return{x:(e-o)*r,y:(t-s)*i,largo:o,alto:s}}function a(a){let o=e(a,n,[`uFoto`,`uPasso`,`uMisura`,`uAccesa`,`uLuce`]);if(!o)return null;let{gl:s,u:c}=o,l=null,u=1,d={x:.5,y:.32,zoom:1},f={accesa:0,luce:[-.75,-.5]},p=()=>{if(!l)return;let[e,t]=o.adatta();s.uniform2f(c.uMisura,e,t),s.uniform1f(c.uAccesa,f.accesa),s.uniform2f(c.uLuce,...f.luce),o.disegna()},m=e=>{if(!l)return;let{dati:n,w:a,h:o}=function(e,n,a,o,s){let c=Math.round(Math.sqrt(t*(s?.25:1)*a)),l=Math.round(c/a),u=c/1024,d=document.createElement(`canvas`);d.width=c,d.height=l;let f=d.getContext(`2d`,{willReadFrequently:!0}),p=i(e.width,e.height,a,o);f.fillStyle=`#fff`,f.fillRect(0,0,c,l),f.drawImage(e,p.x,p.y,p.largo,p.alto,0,0,c,l);let{data:m}=f.getImageData(0,0,c,l),h=c*l,g=new Float32Array(h);for(let e=0;e<h;e++)g[e]=(.3*m[e*4]+.59*m[e*4+1]+.11*m[e*4+2])/255;if(!n){let e=new Uint32Array(256);for(let t=0;t<h;t++)e[Math.min(255,g[t]*255)|0]++;let t=t=>{let n=0;for(let r=0;r<256;r++)if((n+=e[r])>=h*t)return r/255;return 1},[n,i]=[t(.01),t(.994)],a=1/Math.max(.08,i-n);for(let e=0;e<h;e++)g[e]=Math.min(1,Math.max(0,(g[e]-n)*a));let o=r(g,c,l,Math.round(16*u));g=g.map((e,t)=>.05+.95*Math.min(1,Math.max(0,e+(e-o[t])*.4))**1.08)}let[_,v]=[r(g,c,l,Math.max(1,Math.round(2*u))),r(g,c,l,Math.round(22*u))],y=new Uint8Array(h*4);for(let e=0;e<h;e++)y[e*4]=g[e]*255,y[e*4+1]=_[e]*255,y[e*4+2]=v[e]*255,y[e*4+3]=255;return{dati:y,w:c,h:l}}(l.img,l.pronta,u,d,e);s.uniform2f(c.uPasso,1/a,1/o),s.texImage2D(s.TEXTURE_2D,0,s.RGBA,a,o,0,s.RGBA,s.UNSIGNED_BYTE,n),p()};return{foto(e,t,n){l&&l.img!==e&&l.img.close?.(),l={img:e,pronta:t},n&&(d=n),m()},inquadra(e,t){({rapporto:u,vista:d}={rapporto:u,vista:d,...e}),m(t)},corsa(){if(!l)return[0,0];let{width:e,height:t}=l.img,n=i(e,t,u,d);return[e-n.largo>1?n.largo/(e-n.largo):0,t-n.alto>1?n.alto/(t-n.alto):0]},cambia(e){Object.assign(f,e),p()},distruggi(){l?.img.close?.(),s.getExtension(`WEBGL_lose_context`)?.loseContext()}}}export{a as creaLitofania};