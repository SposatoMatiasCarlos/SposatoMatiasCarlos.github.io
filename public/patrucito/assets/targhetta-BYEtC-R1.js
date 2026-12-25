import{t as e}from"./gl-CNd4YPzv.js";var t=150,n=t/18,r=.15*t,i=1.7*n,a=3.6*n,o=34,s=`#version 300 es
precision highp float;
in vec2 vUv; out vec4 esce;
uniform sampler2D uForme; uniform vec2 uLato; uniform float uScala; uniform vec3 uPiastra; uniform vec3 uLettere; uniform vec2 uLuce;
const float SP = 11.0;  // fianco della piastra in vista, in pixel della trama
const float SL = 7.0;   // fianco delle lettere

float piastra(vec2 p){ return texture(uForme, p / uLato).r; }
float lettere(vec2 p){ return texture(uForme, p / uLato).g; }
float copre(float d){ return clamp(d * uScala + 0.5, 0.0, 1.0); }

// una faccia di plastica stampata: smusso sul bordo, passate dell'ugello in diagonale
vec3 faccia(vec3 c, float d, vec2 verso, vec2 p, float giro){
  float t = clamp(d / 4.2, 0.0, 1.0);
  float nz = sqrt(1.0 - (1.0 - t) * (1.0 - t) * 0.92);
  vec2 riga = giro > 0.0 ? vec2(0.7071, 0.7071) : vec2(0.7071, -0.7071);
  float fine = smoothstep(1.4, 2.6, 3.6 * uScala); // sotto i due pixel le righe si perdono
  float onda = sin(dot(p, riga) * 6.2832 / 3.6) * fine * smoothstep(0.7, 1.0, t);
  vec3 n = normalize(vec3(-verso * sqrt(max(1.0 - nz * nz, 0.0)) + riga * onda * 0.12, nz));
  vec3 l = normalize(vec3(uLuce, 1.05));
  vec3 m = normalize(l + vec3(0.0, 0.0, 1.0));
  float dif = max(dot(n, l), 0.0);
  float largo = pow(max(dot(n, m), 0.0), 9.0);
  float stretto = pow(max(dot(n, m), 0.0), 60.0);
  // luce che scivola sulla faccia piana, dal lato da cui arriva
  float piano = 0.5 + 0.5 * dot((p / uLato - 0.5) * 2.0, normalize(uLuce + 1e-4));
  vec3 lustro = mix(c, vec3(1.0), 0.55);
  return c * (0.5 + 0.55 * dif) + lustro * (largo * 0.08 + stretto * 0.34) + lustro * piano * piano * 0.07;
}
vec3 fianco(vec3 c, float a, float spesso){
  float strati = 0.5 + 0.5 * sin(a * spesso * 6.2832 / 2.4);
  return c * (0.5 - 0.2 * a) * (0.86 + 0.14 * strati);
}

void main(){
  vec2 p = vUv * uLato;
  float e = 1.2;
  float dp = piastra(p);
  float dl = lettere(p + vec2(0.0, SL));
  vec2 gp = vec2(piastra(p + vec2(e, 0.0)) - piastra(p - vec2(e, 0.0)), piastra(p + vec2(0.0, e)) - piastra(p - vec2(0.0, e))) / (2.0 * e);
  vec2 q = p + vec2(0.0, SL);
  vec2 gl2 = vec2(lettere(q + vec2(e, 0.0)) - lettere(q - vec2(e, 0.0)), lettere(q + vec2(0.0, e)) - lettere(q - vec2(0.0, e))) / (2.0 * e);

  // l'ombra sulla pagina
  float buio = smoothstep(-15.0, 9.0, piastra(p - vec2(3.0, SP + 12.0))) * 0.26;
  vec4 o = vec4(uPiastra * 0.1 * buio, buio);

  float a = 0.0, quale = 1.0;
  for (int i = 1; i <= 11; i++) {
    float t = float(i) / 11.0;
    float k = copre(piastra(p - vec2(0.0, t * SP)));
    if (k > a) { a = k; quale = t; }
  }
  o = mix(o, vec4(fianco(uPiastra, quale, SP), 1.0), a);

  // faccia della piastra, con l'ombra delle lettere
  vec3 cp = faccia(uPiastra, dp, gp, p, 1.0);
  float ombra = smoothstep(-7.0, 5.0, lettere(p - vec2(uLuce.x * -4.0, 5.0)));
  float contatto = smoothstep(-5.0, 1.0, lettere(p));
  cp *= 1.0 - 0.34 * ombra - 0.2 * contatto;
  o = mix(o, vec4(cp, 1.0), copre(dp));

  a = 0.0; quale = 1.0;
  for (int i = 0; i <= 7; i++) {
    float t = float(i) / 7.0;
    float k = copre(lettere(p + vec2(0.0, SL * (1.0 - t))));
    if (k > a + 0.001) { a = k; quale = t; }
  }
  o = mix(o, vec4(fianco(uLettere, quale, SL) * 1.12, 1.0), a);
  o = mix(o, vec4(faccia(uLettere, dl, gl2, q, -1.0), 1.0), copre(dl));
  esce = o;
}`;function c(e,{famiglia:n,corpo:s},c){let l=document.createElement(`canvas`).getContext(`2d`,{willReadFrequently:!0}),u=`400 ${t*s}px "${n}"`;l.font=u;let d=l.measureText(e||` `),[f,p]=[d.actualBoundingBoxLeft,d.actualBoundingBoxRight],[m,h]=[Math.max(d.actualBoundingBoxAscent,t*.62),Math.max(d.actualBoundingBoxDescent,4)],g=c?t*.6:0,_=e?t*.14:0,v=Math.max(f+p,e?t*.5:0)+(c?_+g:0),y=a*1.55,b=Math.ceil(v+113),x=Math.ceil(m+h+2*r+y+o+8),S=56.5+f,C=77+m,[w,T]=[b/2,38],E=(e,t)=>{l.canvas.width=b,l.canvas.height=x,l.font=u,l.lineJoin=l.lineCap=`round`,l.fillStyle=l.strokeStyle=`#fff`,e();let{data:n}=l.getImageData(0,0,b,x),r=new Uint8ClampedArray(b*x);for(let e=0;e<r.length;e++)r[e]=n[e*4+3];return t?.(r),function(e,t,n){let r=1e12,i=Math.max(t,n),a=new Float64Array(i),o=new Float64Array(i),s=new Int32Array(i),c=new Float64Array(i+1),l=e=>{let t=0;s[0]=0,c[0]=-1e12,c[1]=r;for(let n=1;n<e;n++){let e;do{let r=s[t];e=(a[n]-a[r]+n*n-r*r)/(2*(n-r))}while(e<=c[t]&&--t>=0);s[++t]=n,c[t]=e,c[t+1]=r}t=0;for(let n=0;n<e;n++){for(;c[t+1]<n;)t++;o[n]=a[s[t]]+(n-s[t])**2}},u=e=>{for(let r=0;r<t;r++){for(let i=0;i<n;i++)a[i]=e[i*t+r];l(n);for(let i=0;i<n;i++)e[i*t+r]=o[i]}for(let r=0;r<n;r++){for(let n=0;n<t;n++)a[n]=e[r*t+n];l(t);for(let n=0;n<t;n++)e[r*t+n]=o[n]}return e},d=new Float64Array(t*n),f=new Float64Array(t*n);for(let t=0;t<d.length;t++){let n=e[t]/255;d[t]=n>=1?0:n<=0?r:Math.max(0,.5-n)**2,f[t]=n>=1?r:n<=0?0:Math.max(0,n-.5)**2}return u(d),u(f),Float32Array.from(d,(e,t)=>Math.sqrt(f[t])-Math.sqrt(e))}(r,b,x)},D=c&&new Path2D;return D?.addPath(new Path2D(c.d),new DOMMatrix().translate(S+p+_,C-g*.98).scale(g/24)),{w:b,h:x,ox:w,oy:T,p:E(()=>{l.lineWidth=r*2,l.strokeText(e,S,C),l.fillText(e,S,C),D&&(l.stroke(D),l.fill(D)),l.lineWidth=t*.3,l.beginPath(),l.moveTo(56.5,C-t*.3),l.lineTo(b-o-r,C-t*.3),l.stroke(),l.beginPath(),l.arc(w,T,a,0,7),l.fill(),l.fillRect(w-a*.82,T,a*1.64,C-t*.3-T)},e=>{{let t=b,n=new Uint8Array(t*x),r=[0];for(n[0]=1;r.length;){let i=r.pop(),a=i%t;for(let o of[a>0?i-1:-1,a<t-1?i+1:-1,i-t,i+t])o>=0&&o<e.length&&!n[o]&&e[o]<128&&(n[o]=1,r.push(o))}let i=[];for(let t=0;t<e.length;t++)!n[t]&&e[t]<128&&i.push(t);for(let n of i)for(let r=-2;r<=2;r++)for(let i=-2;i<=2;i++)e[n+r*t+i]=255}for(let t=Math.floor(T-i)-1;t<=T+i+1;t++)for(let n=Math.floor(w-i)-1;n<=w+i+1;n++)e[t*b+n]*=1-Math.max(0,Math.min(1,i-Math.hypot(n+.5-w,t+.5-T)+.5))}),l:E(()=>{l.fillText(e,S,C),D&&l.fill(D)})}}var l=e=>[1,3,5].map(t=>parseInt(e.slice(t,t+2),16)/255);function u(t){let r=e(t,s,[`uLato`,`uScala`,`uPiastra`,`uLettere`,`uLuce`],{solo2:!0});if(!r)return null;let{gl:i,u:a}=r,o=null,u=[-.45,-.6];return{scrivi(e,t,r){o=c(e,t,r);let{w:s,h:l,p:u,l:d}=o,f=new Float32Array(s*l*2);for(let e=0;e<u.length;e++)f[e*2]=u[e],f[e*2+1]=d[e];return i.texImage2D(i.TEXTURE_2D,0,i.RG16F,s,l,0,i.RG,i.FLOAT,f),i.uniform2f(a.uLato,s,l),{largo:s/n,alto:l/n,x:o.ox/n,y:o.oy/n}},colora(e,t){i.uniform3f(a.uPiastra,...l(e)),i.uniform3f(a.uLettere,...l(t))},luce(e,t){u[0]=e,u[1]=t},disegna:()=>{if(!o)return;let[e]=r.adatta();i.uniform1f(a.uScala,e/o.w),i.uniform2f(a.uLuce,...u),r.disegna()},distruggi(){i.getExtension(`WEBGL_lose_context`)?.loseContext()}}}export{u as creaTarghetta};