/* Oído Atento v4 · lógica del cliente */
const COL={peligro:"#ff6b6b",llamado:"#ffc145",casa:"#4fd8c8",calle:"#8fb6ff",voz:"#c9b6ff",otro:"#a9c0d6"};
const NOMBRE_CAT={peligro:"Peligro",llamado:"Llamado",casa:"Casa",calle:"Calle",voz:"Voz",otro:"Otro"};
const HAP={peligro:[500,100,500,100,500],llamado:[300,150,300],calle:[150,100,150],casa:[100],voz:[80],otro:[150]};
const SR=16000,RING=SR*12,N=1024;
const $=s=>document.querySelector(s);
const ETQ={
  gemini:"Gemini",
  gemma:"Gemma (OpenRouter)",
  "gemma+gemini":"Gemma → Gemini",
  "gemini+gemma":"Gemini + Gemma",
  local:"Tu sonido"
};
const PK="oido_perfil",CK="oido_codigo",HK="oido_historial",MK="misSonidos",TK="oido_transcripcion",UK="oido_uid";
let usuarioFirebase=null, firebaseAuth=null, firebaseApi=null, syncSuspendido=false, syncTimer=null, syncEnCurso=false, syncPendiente=false, datosNubeCargados=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const leer=(k,def)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??def;}catch(e){return def;}};
const guardar=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));if([PK,HK,MK,TK].includes(k))programarSync();}catch(e){if(typeof err==="function")err("No hay espacio suficiente en este dispositivo. Tus datos en la nube no se han borrado.");}};

/* ---------- Estado ---------- */
let P=Object.assign({nombre:"",contactos:[],tema:"auto",fuente:"normal",motor:"auto",idioma:"es",listo:false},leer(PK,{}));
let ctx,stream,proc,fuente,modo="alertas",activo=false,wl=null,camStream=null,camCtx=false;
const ring=new Float32Array(RING);let total=0,resto=0;
let piso=0.004,captura=null,bloqueadoHasta=0,envios=[];
let eventos=leer(HK,[]);let misSonidos=leer(MK,[]);let transcripcion=leer(TK,[]);let filtro="todos";
const guardarPerfil=()=>guardar(PK,P);
const err=t=>{$("#error").textContent=t||"";};
const claseChip=m=>m&&m.includes("+")?"gemma":m;
const chip=m=>m?`<span class="chip ${claseChip(m)}">${esc(ETQ[m]||m)}</span>`:"";
if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});

function aplicarApariencia(){
  const tema=P.tema==="auto"?(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"oscuro":"claro"):P.tema;
  document.documentElement.dataset.tema=tema;document.documentElement.dataset.fuente=P.fuente;
  const c={oscuro:"#101b35",claro:"#f4f7ff",contraste:"#000000"}[tema]||"#f4f7ff";
  document.querySelector('meta[name="theme-color"]').setAttribute("content",c);
}
if(window.matchMedia){
  const mq=window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener?.("change",()=>{if(P.tema==="auto")aplicarApariencia();});
}



/* ---------- Idiomas de interfaz (los resultados de IA conservan su idioma original) ---------- */
const DICC={
en:{
"Escuchar":"Listen","Ver":"See","Hablar":"Speak","Tu día":"Your day","Perfil":"Profile",
"Empezar a escuchar":"Start listening","Detenido":"Stopped","Alertas":"Alerts","Conversación":"Conversation",
"Cámara de contexto: apagada":"Context camera: off","Sensibilidad":"Sensitivity","Subtítulos en vivo":"Live captions",
"Empieza a escuchar. La transcripción usa Gemini.":"Start listening. Transcription uses Gemini.",
"Resumir":"Summarize","Limpiar":"Clear","Lo último que sonó":"Latest sounds",
"Mira y explica":"See and explain","Encender cámara":"Turn on camera","Explicar lo que veo":"Explain what I see",
"Hablar con otra persona":"Talk to someone","Escribe y la app lo dice en voz alta, o muéstrale la pantalla en letras grandes.":"Type and let the app speak aloud, or show the screen in large text.",
"Decir en voz alta":"Speak aloud","Mostrar en grande":"Show large","Apariencia":"Appearance","Tema":"Theme",
"Automático":"Automatic","Claro":"Light","Oscuro":"Dark","Contraste":"High contrast",
"Tamaño de letra":"Text size","Normal":"Normal","Grande":"Large","Enorme":"Extra large",
"Idioma":"Language","Idioma de la aplicación":"App language","Español":"Spanish","English":"English",
"Aprende a usar Oído Atento":"Learn to use Oído Atento","Ver tutorial interactivo":"Open interactive tutorial",
"Motor de IA":"AI engine","Gemma primero":"Gemma first","Solo Gemini":"Gemini only","Solo Gemma":"Gemma only",
"Contactos de confianza":"Trusted contacts","Agregar":"Add","Mis sonidos":"My sounds","Probar sin micrófono":"Try without microphone",
"Cuenta":"Account","Repetir configuración":"Repeat setup","Cerrar sesión y borrar datos":"Sign out and erase data",
"Pedir ayuda":"Ask for help","Informe con IA":"AI report","Borrar historial":"Clear history","Pregúntale a la app":"Ask the app",
"Preguntar":"Ask","Todos":"All","Peligro":"Danger","Llamado":"Call","Casa":"Home","Calle":"Street","Voz":"Voice","Otro":"Other",
"Ver tutorial interactivo":"Open interactive tutorial"
},
qu:{
"Escuchar":"Uyariy","Ver":"Qhaway","Hablar":"Rimay","Tu día":"Punchawniyki","Perfil":"Kikinmanta",
"Empezar a escuchar":"Uyariyta qallariy","Detenido":"Sayasqa","Alertas":"Willakuykuna","Conversación":"Rimanakuy",
"Cámara de contexto: apagada":"Contextopa kamaran: wañusqa","Sensibilidad":"Sensibilidad",
"Subtítulos en vivo":"Kawsaypi qillqasqa","Resumir":"Pisiyachiy","Limpiar":"Pichay",
"Lo último que sonó":"Qhipa uyarisqa","Mira y explica":"Qhaway hinaspa willay",
"Encender cámara":"Kámara kichay","Explicar lo que veo":"Imataq rikuni willay",
"Hablar con otra persona":"Huk runawan rimay","Decir en voz alta":"Sinchita rimay",
"Mostrar en grande":"Hatun qillqapi rikuchiy","Apariencia":"Rikchaynin","Tema":"Llimp'i",
"Automático":"Kikillanmanta","Claro":"K'anchay","Oscuro":"Tutayaq","Contraste":"Hatun rikuchiy",
"Tamaño de letra":"Qillqap sayaynin","Normal":"Chawpi","Grande":"Hatun","Enorme":"Ancha hatun",
"Idioma":"Simi","Idioma de la aplicación":"Aplikasiyunpa simin","Español":"Kastilla simi","English":"Ingles simi",
"Aprende a usar Oído Atento":"Oído Atentota yachakuy","Ver tutorial interactivo":"Yachachiyta qhaway",
"Motor de IA":"IA llamk'achiq","Gemma primero":"Gemma ñawpaq","Solo Gemini":"Gemini sapalla","Solo Gemma":"Gemma sapalla",
"Contactos de confianza":"Yuyayniyki runakuna","Agregar":"Yapay","Mis sonidos":"Uyariyniykuna",
"Probar sin micrófono":"Micrófono mana kaqpi yantay","Cuenta":"Yupay",
"Repetir configuración":"Qallariyta yapamuy","Cerrar sesión y borrar datos":"Lluqsiy hinaspa willaykunata pichay",
"Pedir ayuda":"Yanapayta mañay","Informe con IA":"IA willay","Borrar historial":"Ñawpaqta pichay",
"Pregúntale a la app":"Aplikasiyunta tapuy","Preguntar":"Tapuy","Todos":"Llapallan",
"Peligro":"Manchay","Llamado":"Waqyay","Casa":"Wasi","Calle":"Ñan","Voz":"Rimay","Otro":"Huk"
}};
const TEXTO_BASE=new WeakMap(),ATRIBUTOS_BASE=new WeakMap();
function traducirInterfaz(){
  const lang=P.idioma||"es",dict=DICC[lang]||{};
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(n=>{
    if(!TEXTO_BASE.has(n))TEXTO_BASE.set(n,n.nodeValue);
    const raw=TEXTO_BASE.get(n),trim=raw.trim();
    n.nodeValue=raw.replace(trim,dict[trim]||trim);
  });
  document.querySelectorAll("[placeholder],[aria-label],[title]").forEach(el=>{
    let base=ATRIBUTOS_BASE.get(el);if(!base){base={};["placeholder","aria-label","title"].forEach(a=>base[a]=el.getAttribute(a));ATRIBUTOS_BASE.set(el,base);}
    ["placeholder","aria-label","title"].forEach(a=>{const v=base[a];if(v)el.setAttribute(a,dict[v]||v);});
  });
}
const traductorObs=new MutationObserver(muts=>{
  if(muts.some(m=>m.addedNodes&&m.addedNodes.length))traducirInterfaz();
});
traductorObs.observe(document.body,{childList:true,subtree:true});
function cambiarIdioma(lang){P.idioma=lang;guardarPerfil();traducirInterfaz();}

/* ---------- Cuenta y sincronización segura con Firebase ---------- */
const FIREBASE_CONFIG={
  apiKey:"AIzaSyAQ9NGcwh0oLOLf1QjW3gIFerYSJceFK74",
  authDomain:"oido-atento.firebaseapp.com",
  projectId:"oido-atento",
  storageBucket:"oido-atento.firebasestorage.app",
  messagingSenderId:"845859559552",
  appId:"1:845859559552:web:d73ecfd773555f7266ee65"
};
async function iniciarFirebase(){
  try{
    const [appMod,authMod]=await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js")
    ]);
    const app=appMod.getApps().length?appMod.getApp():appMod.initializeApp(FIREBASE_CONFIG);
    firebaseAuth=authMod.getAuth(app);firebaseApi=authMod;
    return await new Promise(resolve=>{
      let primera=true;
      authMod.onAuthStateChanged(firebaseAuth,async user=>{
        if(!user){
          if(usuarioFirebase)guardarRespaldoYLimpiar(usuarioFirebase.uid);
          usuarioFirebase=null;datosNubeCargados=false;syncPendiente=false;
          clearTimeout(syncTimer);syncTimer=null;
          pantallaCuenta();
          if(primera){primera=false;resolve(false);}
          return;
        }
        usuarioFirebase=user;
        try{
          await cargarYUnirDatos(user);
          if(P.listo)entrarApp();else iniciarIntro();
          if(primera){primera=false;resolve(true);}
        }catch(e){
          datosNubeCargados=false;
          mostrarErrorCuenta(user,e);
          if(primera){primera=false;resolve(false);}
        }
      });
    });
  }catch(e){
    mostrarPantalla(`<div class="pant">${LOGO}<h1>Oído Atento</h1><p role="alert">No se pudo conectar con Firebase. Revisa la conexión a internet e inténtalo nuevamente.</p><button id="btnReintentarFirebase">Reintentar</button></div>`);
    $("#btnReintentarFirebase").onclick=()=>location.reload();return false;
  }
}
function mostrarErrorCuenta(user,error){
  mostrarPantalla(`<div class="pant">${LOGO}<h1>No se pudieron cargar tus datos</h1>
    <p class="ayuda" role="alert">No se pudo confirmar la sincronización de esta cuenta. Para proteger tu información, Oído Atento no abrirá los datos locales hasta completar la carga.</p>
    <p class="ayuda">Revisa tu conexión y vuelve a intentarlo.</p>
    <div class="acciones"><button id="btnReintentarDatos">Reintentar</button><button class="sec" id="btnSalirError">Cerrar sesión</button></div></div>`);
  $("#btnReintentarDatos").onclick=async()=>{
    $("#btnReintentarDatos").disabled=true;
    try{await cargarYUnirDatos(user);if(P.listo)entrarApp();else iniciarIntro();}
    catch(e){mostrarErrorCuenta(user,e);}
  };
  $("#btnSalirError").onclick=async()=>{
    try{await firebaseApi.signOut(firebaseAuth);}catch(e){mostrarErrorCuenta(user,e);}
  };
}
function pantallaCuenta(mensaje="") {
  mostrarPantalla(`<div class="pant">${LOGO}<h1>Oído Atento</h1>
    <p class="ayuda">Inicia sesión o crea una cuenta para guardar tu perfil, contactos, historial y sonidos en la nube y recuperarlos en otros dispositivos.</p>
    <label for="cuentaEmail">Correo electrónico</label><input id="cuentaEmail" type="email" autocomplete="email" placeholder="tucorreo@ejemplo.com">
    <label for="cuentaClave">Contraseña</label><input id="cuentaClave" type="password" autocomplete="current-password" minlength="6" placeholder="Mínimo 6 caracteres">
    <p id="msgCuenta" role="alert" style="color:var(--peligro);min-height:1.4em;margin:0">${esc(mensaje)}</p>
    <div class="acciones"><button id="btnLoginCuenta">Iniciar sesión</button><button class="sec" id="btnCrearCuenta">Crear cuenta</button></div>
    <p class="ayuda">Si este dispositivo ya tiene información guardada, se conservará y se copiará a tu cuenta durante la primera sincronización. No se borrará la copia local.</p></div>`);
  const datos=()=>({email:$("#cuentaEmail").value.trim(),password:$("#cuentaClave").value});
  const ejecutar=async crear=>{
    const d=datos();if(!d.email||!d.password){$("#msgCuenta").textContent="Escribe tu correo y contraseña.";return;}
    if(d.password.length<6){$("#msgCuenta").textContent="La contraseña debe tener al menos 6 caracteres.";return;}
    $("#btnLoginCuenta").disabled=$("#btnCrearCuenta").disabled=true;$("#msgCuenta").textContent=crear?"Creando cuenta…":"Iniciando sesión…";
    try{if(crear)await firebaseApi.createUserWithEmailAndPassword(firebaseAuth,d.email,d.password);else await firebaseApi.signInWithEmailAndPassword(firebaseAuth,d.email,d.password);}
    catch(e){$("#msgCuenta").textContent=({"auth/email-already-in-use":"Este correo ya tiene una cuenta. Inicia sesión.","auth/invalid-email":"El correo no es válido.","auth/weak-password":"La contraseña es demasiado sencilla.","auth/invalid-credential":"Correo o contraseña incorrectos.","auth/network-request-failed":"No hay conexión. Tus datos locales siguen conservados."})[e.code]||"No se pudo completar el acceso. Revisa los datos e inténtalo nuevamente.";$("#btnLoginCuenta").disabled=$("#btnCrearCuenta").disabled=false;}
  };
  $("#btnLoginCuenta").onclick=()=>ejecutar(false);$("#btnCrearCuenta").onclick=()=>ejecutar(true);
  $("#cuentaClave").onkeydown=e=>{if(e.key==="Enter")ejecutar(false);};
}
function datosLocales(){return {perfil:P,historial:eventos,sonidos:misSonidos,transcripcion};}
function hayDatosLocales(d=datosLocales()){
  const p=d.perfil||{};
  return !!(p.listo||p.nombre||p.contactos?.length||d.historial?.length||d.sonidos?.length||d.transcripcion?.length);
}
function claveElemento(x){return JSON.stringify(x);}
function unirListas(a,b){const m=new Map();[...(a||[]),...(b||[])].forEach(x=>m.set(claveElemento(x),x));return [...m.values()];}
function guardarRespaldo(uid,datos){
  if(!uid||!hayDatosLocales(datos))return;
  try{localStorage.setItem("oido_respaldo_"+uid,JSON.stringify(datos));}catch(e){}
}
function leerRespaldo(uid){
  try{return JSON.parse(localStorage.getItem("oido_respaldo_"+uid)||"null");}catch(e){return null;}
}
function limpiarDatosActivos(){
  P={nombre:"",contactos:[],tema:"auto",fuente:"normal",motor:"auto",idioma:"es",listo:false};
  eventos=[];misSonidos=[];transcripcion=[];
  try{
    localStorage.setItem(PK,JSON.stringify(P));
    localStorage.setItem(HK,"[]");localStorage.setItem(MK,"[]");localStorage.setItem(TK,"[]");
  }catch(e){}
}
function guardarRespaldoYLimpiar(uid){
  guardarRespaldo(uid,datosLocales());
  syncSuspendido=true;
  clearTimeout(syncTimer);syncTimer=null;
  syncPendiente=false;datosNubeCargados=false;
  limpiarDatosActivos();
  syncSuspendido=false;
}
async function cargarYUnirDatos(user){
  syncSuspendido=true;
  try{
    const uidAnterior=localStorage.getItem(UK);
    let locales=datosLocales();
    const mismoUsuario=!uidAnterior||uidAnterior===user.uid;
    if(uidAnterior&&uidAnterior!==user.uid){
      guardarRespaldo(uidAnterior,locales);
      limpiarDatosActivos();
      locales=leerRespaldo(user.uid)||{perfil:{},historial:[],sonidos:[],transcripcion:[]};
    }else if(uidAnterior===user.uid){
      const respaldo=leerRespaldo(user.uid);
      if(respaldo){
        locales={
          perfil:Object.assign({},respaldo.perfil||{},locales.perfil||{}),
          historial:unirListas(respaldo.historial||[],locales.historial||[]),
          sonidos:unirListas(respaldo.sonidos||[],locales.sonidos||[]),
          transcripcion:unirListas(respaldo.transcripcion||[],locales.transcripcion||[])
        };
      }
    }
    const token=await user.getIdToken(true);
    const r=await fetch("/api/datos",{headers:{Authorization:"Bearer "+token}});
    const nube=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(nube.detail||"No se pudieron recuperar los datos de la nube.");
    localStorage.setItem(UK,user.uid);
    datosNubeCargados=true;
    if(nube.existe){
      P=Object.assign({nombre:"",contactos:[],tema:"auto",fuente:"normal",motor:"auto",idioma:"es",listo:false},nube.perfil||{});
      if(hayDatosLocales(locales)){
        const lp=locales.perfil||{};
        if(lp.listo||lp.nombre||lp.contactos?.length||lp.tema!=="auto"||lp.fuente!=="normal"||lp.motor!=="auto"||lp.idioma!=="es")P=Object.assign({},P,lp);
      }
      P.contactos=unirListas(nube.perfil?.contactos||[],locales.perfil?.contactos||[]);
      eventos=unirListas(nube.historial||[],locales.historial||[]).sort((a,b)=>(a.ts||0)-(b.ts||0)).slice(-200);
      misSonidos=unirListas(nube.sonidos||[],locales.sonidos||[]);
      transcripcion=unirListas(nube.transcripcion||[],locales.transcripcion||[]).slice(-500);
    }else{
      P=Object.assign({nombre:"",contactos:[],tema:"auto",fuente:"normal",motor:"auto",idioma:"es",listo:false},locales.perfil||{});
      eventos=locales.historial||[];misSonidos=locales.sonidos||[];transcripcion=locales.transcripcion||[];
    }
    guardar(PK,P);guardar(HK,eventos);guardar(MK,misSonidos);guardar(TK,transcripcion);
    await sincronizarNube(true);
    setEstadoNube("Sincronizado. Tus datos están guardados en este dispositivo y en la nube.");
  }finally{syncSuspendido=false;}
}
function setEstadoNube(texto,alerta=false){
  let el=$("#estadoNube");if(!el&&$("#app")){el=document.createElement("p");el.id="estadoNube";el.className="ayuda";el.setAttribute("role","status");$("#app").prepend(el);}
  if(el){el.textContent=texto;el.style.color=alerta?"var(--peligro)":"var(--texto-secundario,inherit)";}
}
function programarSync(){
  if(syncSuspendido||!usuarioFirebase||!datosNubeCargados)return;syncPendiente=true;clearTimeout(syncTimer);syncTimer=setTimeout(()=>sincronizarNube(false).catch(()=>{}),1200);
}
async function sincronizarNube(forzar=false){
  if(!usuarioFirebase||!datosNubeCargados||syncEnCurso||(!syncPendiente&&!forzar))return;
  syncEnCurso=true;syncPendiente=false;
  try{
    const token=await usuarioFirebase.getIdToken();
    const r=await fetch("/api/datos",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(datosLocales())});
    const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.detail||"No se pudo guardar en la nube.");
    localStorage.setItem(UK,usuarioFirebase.uid);setEstadoNube("Todos tus datos están sincronizados.");
  }catch(e){syncPendiente=true;setEstadoNube("Sin conexión con la nube. Tus datos siguen guardados localmente y se volverán a sincronizar.",true);throw e;}
  finally{syncEnCurso=false;if(syncPendiente&&usuarioFirebase){clearTimeout(syncTimer);syncTimer=setTimeout(()=>sincronizarNube(false).catch(()=>{}),2500);}}
}

/* ---------- Conexión con el servidor ---------- */
async function post(ruta,cuerpo){
  const h={"Content-Type":"application/json"},c=localStorage.getItem(CK);if(c)h["X-Access-Code"]=c;
  if(!usuarioFirebase)throw new Error("Inicia sesión para usar esta función.");
  h.Authorization="Bearer "+await usuarioFirebase.getIdToken();
  const r=await fetch(ruta,{method:"POST",headers:h,body:JSON.stringify(cuerpo)});
  const j=await r.json().catch(()=>({}));
  if(r.status===401)throw new Error(j.detail||"Tu sesión expiró. Cierra sesión e inicia nuevamente.");
  if(!r.ok)throw new Error(j.detail||("Error "+r.status));return j;
}
async function estado(){
  try{const j=await (await fetch("/api/estado")).json();
    $("#chGemini").className="chip "+(j.gemini?"ok":"no");$("#chGemma").className="chip "+(j.gemma?"ok":"no");return j;
  }catch(e){$("#chGemini").className=$("#chGemma").className="chip no";return null;}
}

/* ---------- Pantallas: código de acceso y configuración ---------- */
const LOGO='<div class="logo"><svg class="ico"><use href="#i-ear"/></svg></div>';
function mostrarPantalla(html){$("#app").hidden=true;$("#pantalla").hidden=false;$("#pantalla").innerHTML=html;window.scrollTo(0,0);}
function pantallaCodigo(msg){
  mostrarPantalla(`<div class="pant">${LOGO}<h1>Oído Atento</h1>
    <p class="ayuda">Esta copia está protegida. Escribe el código de acceso que te dieron para usarla.</p>
    <label for="codigo">Código de acceso</label>
    <input id="codigo" type="password" autocomplete="off" autocapitalize="off">
    <p id="msgCodigo" role="alert" style="color:var(--peligro);min-height:1.4em;margin:0">${esc(msg||"")}</p>
    <div class="acciones"><button id="btnEntrar">Entrar</button></div></div>`);
  const entrar=async()=>{
    localStorage.setItem(CK,$("#codigo").value.trim());
    try{const r=await fetch("/api/acceso",{headers:{"X-Access-Code":localStorage.getItem(CK)}});
      if(r.ok)return arrancar();
      localStorage.removeItem(CK);$("#msgCodigo").textContent=r.status===429?"Demasiados intentos. Espera un minuto.":"Código incorrecto.";
    }catch(e){$("#msgCodigo").textContent="No se pudo conectar con el servidor.";}
  };
  $("#btnEntrar").onclick=entrar;$("#codigo").onkeydown=e=>{if(e.key==="Enter")entrar();};
}

let I=null;
function telOk(t){const d=String(t).replace(/\D/g,"");return d.length===9&&d[0]==="9"?d:null;}
function leerIntro(paso){
  if(paso===1)I.nombre=$("#iNombre").value.trim().slice(0,40);
  if(paso===2)I.c=[0,1].map(i=>({n:$("#cn"+i).value.trim().slice(0,40),t:$("#ct"+i).value}));
}
function pantallaIntro(paso,error){
  let cuerpo="";
  if(paso===0)cuerpo=`<h1>Bienvenida a Oído Atento</h1>
    <p class="ayuda">Tu celular escucha por ti y te avisa con color, letras grandes y vibración.</p>
    <div class="tips">
      <div class="tip"><svg class="ico"><use href="#i-ear"/></svg><span><strong>Escucha el entorno.</strong> Timbre, alarma, bocina, o que alguien diga tu nombre.</span></div>
      <div class="tip"><svg class="ico"><use href="#i-eye"/></svg><span><strong>Ve y lee por ti.</strong> Con la cámara explica carteles y lo que pasa alrededor.</span></div>
      <div class="tip"><svg class="ico"><use href="#i-lock"/></svg><span><strong>Tú decides qué sale del celular.</strong> Los sonidos que le enseñas se quedan aquí.</span></div>
    </div>`;
  else if(paso===1)cuerpo=`<h1>¿Cómo te llamas?</h1>
    <p class="ayuda">Si alguien dice tu nombre, la app te avisa. Se guarda solo en este celular.</p>
    <label for="iNombre">Tu nombre o apodo</label><input id="iNombre" type="text" autocomplete="off" maxlength="40" value="${esc(I.nombre)}">`;
  else if(paso===2)cuerpo=`<h1>Contactos de confianza</h1>
    <p class="ayuda">Opcional. Para el botón «Pedir ayuda»: la app prepara un mensaje de WhatsApp y tú lo revisas antes de enviar. No se envía nada por sí sola.</p>
    ${[0,1].map(i=>`<label for="cn${i}">Nombre ${i+1}</label><input id="cn${i}" type="text" maxlength="40" autocomplete="off" value="${esc(I.c[i].n)}">
    <label for="ct${i}">Celular (9 dígitos)</label><input id="ct${i}" type="tel" inputmode="numeric" maxlength="11" placeholder="999 999 999" value="${esc(I.c[i].t)}">`).join("")}`;
  else if(paso===3)cuerpo=`<h1>Cómo quieres verla</h1>
    <p class="ayuda">Tema</p>
    <div class="segmento" id="iTema">${[["auto","Automático"],["claro","Claro"],["oscuro","Oscuro"],["contraste","Contraste"]].map(([v,t])=>`<button class="seg" data-v="${v}" aria-pressed="${I.tema===v}">${t}</button>`).join("")}</div>
    <p class="ayuda" style="margin-top:14px">Tamaño de letra</p>
    <div class="segmento" id="iFuente">${[["normal","Normal"],["grande","Grande"],["enorme","Enorme"]].map(([v,t])=>`<button class="seg" data-v="${v}" aria-pressed="${I.fuente===v}">${t}</button>`).join("")}</div>`;
  else cuerpo=`<h1>¡Listo${I.nombre?", "+esc(I.nombre):""}!</h1>
    <p>Al empezar a escuchar, el navegador te pedirá permiso para el micrófono (y la cámara, si la usas). Acepta para que funcione.</p>
    <div class="tips"><div class="tip"><svg class="ico"><use href="#i-sos"/></svg><span>Es una ayuda, no un sistema de seguridad: no sustituye detectores de humo o gas.</span></div></div>`;
  mostrarPantalla(`<div class="pant"><div class="prog" role="progressbar" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${paso+1}"><span style="width:${(paso+1)*20}%"></span></div>
    ${cuerpo}<p role="alert" style="color:var(--peligro);min-height:1.4em;margin:6px 0 0">${esc(error||"")}</p>
    <div class="acciones">${paso>0?'<button class="sec" id="iAtras">Atrás</button>':""}<button id="iSig">${paso===4?"Entrar a la app":paso===2?"Continuar":"Continuar"}</button></div></div>`);
  if(paso===3){
    $("#iTema").querySelectorAll("button").forEach(b=>b.onclick=()=>{I.tema=b.dataset.v;P.tema=I.tema;aplicarApariencia();pantallaIntro(3);});
    $("#iFuente").querySelectorAll("button").forEach(b=>b.onclick=()=>{I.fuente=b.dataset.v;P.fuente=I.fuente;aplicarApariencia();pantallaIntro(3);});
  }
  if($("#iAtras"))$("#iAtras").onclick=()=>{leerIntro(paso);pantallaIntro(paso-1);};
  $("#iSig").onclick=()=>{
    leerIntro(paso);
    if(paso===1&&!I.nombre)return pantallaIntro(1,"Escribe tu nombre o un apodo para continuar.");
    if(paso===2){
      const cs=[];
      for(const c of I.c){
        if(!c.n&&!c.t)continue;
        const t=telOk(c.t);
        if(!c.n||!t)return pantallaIntro(2,"Cada contacto necesita nombre y un celular de 9 dígitos que empiece con 9. Si no quieres agregar contactos, deja los campos vacíos.");
        cs.push({nombre:c.n,tel:t});
      }
      I.contactos=cs;
    }
    if(paso<4)return pantallaIntro(paso+1);
    P.nombre=I.nombre;P.contactos=I.contactos||[];P.tema=I.tema;P.fuente=I.fuente;P.listo=true;guardarPerfil();entrarApp();
  };
}
function iniciarIntro(){
  I={nombre:P.nombre||"",c:[0,1].map(i=>({n:(P.contactos[i]||{}).nombre||"",t:(P.contactos[i]||{}).tel||""})),contactos:P.contactos,tema:P.tema,fuente:P.fuente};
  pantallaIntro(0);
}



/* ---------- Tutorial interactivo inspirado en la guía de Rumbo ---------- */
const PASOS_TUTORIAL=[
["👂","Bienvenido a Oído Atento","Oído Atento convierte sonidos importantes en avisos visuales, texto grande y vibraciones. No reemplaza alarmas certificadas ni sistemas de emergencia."],
["🔊","Escuchar el entorno","Entra en Escuchar y pulsa el botón central. Mantén la app abierta y permite el uso del micrófono. Puedes ajustar la sensibilidad según el entorno."],
["📷","Cámara de contexto","Activa la cámara para añadir contexto visual cuando la app analiza un sonido. También puedes entrar en Ver para fotografiar un cartel o una escena y pedir una explicación."],
["💬","Conversación y Hablar","Conversación muestra subtítulos de voz cuando hay conexión con Gemini. En Hablar puedes escribir un mensaje, reproducirlo en voz alta o mostrarlo en letras grandes."],
["🗂️","Tu día y Mis sonidos","Tu día organiza el historial y permite generar un informe. En Perfil puedes enseñar a la app sonidos habituales de tu casa para reconocerlos localmente."],
["🆘","Pedir ayuda y privacidad","Puedes preparar un mensaje para tus contactos y revisarlo antes de abrir WhatsApp. El envío nunca es automático. Tus contactos e historial se guardan en este navegador."]
];
let pasoTutorial=0;
function pintarTutorial(){
 const [ico,titulo,desc]=PASOS_TUTORIAL[pasoTutorial];
 $("#tutIcono").textContent=ico;$("#tutTitulo").textContent=titulo;$("#tutTexto").textContent=desc;
 $("#tutPaso").textContent=`PASO ${pasoTutorial+1} DE ${PASOS_TUTORIAL.length}`;
 $("#tutPuntos").innerHTML=PASOS_TUTORIAL.map((_,i)=>`<i class="${i===pasoTutorial?"on":""}"></i>`).join("");
 $("#tutAtras").disabled=pasoTutorial===0;
 $("#tutSiguiente").textContent=pasoTutorial===PASOS_TUTORIAL.length-1?"Terminar":"Siguiente";
}
function abrirTutorial(){pasoTutorial=0;pintarTutorial();$("#tutorial").hidden=false;}
$("#tutCerrar").onclick=()=>$("#tutorial").hidden=true;
$("#tutAtras").onclick=()=>{if(pasoTutorial>0){pasoTutorial--;pintarTutorial();}};
$("#tutSiguiente").onclick=()=>{if(pasoTutorial<PASOS_TUTORIAL.length-1){pasoTutorial++;pintarTutorial();}else $("#tutorial").hidden=true;};
$("#btnTutorial").onclick=abrirTutorial;

/* ---------- Entrar a la app ---------- */
function entrarApp(){
  aplicarApariencia();$("#pantalla").hidden=true;$("#pantalla").innerHTML="";$("#app").hidden=false;
  $("#saludo").textContent=P.nombre?"Hola, "+P.nombre:"Hola";
  marcarSeg("#segTema","tema",P.tema);marcarSeg("#segFuente","fuente",P.fuente);marcarSeg("#segMotor","motor",P.motor);
  $("#nombre").value=P.nombre;
  if($("#idiomaApp"))$("#idiomaApp").value=P.idioma||"es";
  if($("#idiomaApp"))$("#idiomaApp").onchange=()=>cambiarIdioma($("#idiomaApp").value);
  pintarRecientes();pintarMios();if($("#conv"))$("#conv").textContent=transcripcion.join("\n");mostrarCorreoCuenta();irA("escuchar");estado();traducirInterfaz();
}
async function arrancar(){
  aplicarApariencia();
  const est=await estado();
  if(est&&est.requiere_codigo){
    let ok=false;try{const r=await fetch("/api/acceso",{headers:{"X-Access-Code":localStorage.getItem(CK)||""}});ok=r.ok;}catch(e){}
    if(!ok){localStorage.removeItem(CK);return pantallaCodigo();}
  }
  await iniciarFirebase();
}

/* ---------- Pestañas y ajustes ---------- */
function irA(tab){
  document.querySelectorAll("nav button").forEach(x=>x.setAttribute("aria-selected",x.dataset.tab===tab));
  document.querySelectorAll("section.tab").forEach(s=>s.hidden=s.id!=="t-"+tab);window.scrollTo(0,0);
  if(tab==="dia")pintarDia();if(tab==="perfil")pintarPerfil();
}
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>irA(b.dataset.tab));
function marcarSeg(sel,attr,val){document.querySelectorAll(sel+" button").forEach(b=>b.setAttribute("aria-pressed",b.dataset[attr]===val));}
document.querySelectorAll("#segTema button").forEach(b=>b.onclick=()=>{P.tema=b.dataset.tema;guardarPerfil();aplicarApariencia();marcarSeg("#segTema","tema",P.tema);});
document.querySelectorAll("#segFuente button").forEach(b=>b.onclick=()=>{P.fuente=b.dataset.fuente;guardarPerfil();aplicarApariencia();marcarSeg("#segFuente","fuente",P.fuente);});
document.querySelectorAll("#segMotor button").forEach(b=>b.onclick=()=>{P.motor=b.dataset.motor;guardarPerfil();marcarSeg("#segMotor","motor",P.motor);});
$("#nombre").oninput=()=>{P.nombre=$("#nombre").value.trim().slice(0,40);guardarPerfil();pintarPerfil();$("#saludo").textContent=P.nombre?"Hola, "+P.nombre:"Hola";};
$("#mAlertas").onclick=()=>{modo="alertas";$("#mAlertas").setAttribute("aria-pressed",true);$("#mConv").setAttribute("aria-pressed",false);$("#cardConv").hidden=true;};
$("#mConv").onclick=()=>{modo="conv";$("#mAlertas").setAttribute("aria-pressed",false);$("#mConv").setAttribute("aria-pressed",true);$("#cardConv").hidden=false;};
function mostrarCuota(){const n=Date.now();envios=envios.filter(t=>n-t<60000);$("#txtCuota").textContent="Gemini este minuto: "+envios.length;}
setInterval(mostrarCuota,2000);mostrarCuota();setInterval(()=>{if(!$("#app").hidden)estado();},10000);
$("#btnSalir").onclick=async()=>{
  if(!firebaseAuth||!usuarioFirebase)return;
  const uid=usuarioFirebase.uid;
  try{await sincronizarNube(true);}
  catch(e){
    if(!confirm("No se pudo confirmar la sincronización. Se conservará una copia local de esta cuenta. ¿Quieres cerrar sesión de todas formas?"))return;
  }
  guardarRespaldo(uid,datosLocales());
  try{await firebaseApi.signOut(firebaseAuth);}
  catch(e){setEstadoNube("No se pudo cerrar la sesión. Tus datos siguen disponibles.",true);}
};
const btnSalirTexto=$("#btnSalir");if(btnSalirTexto)btnSalirTexto.textContent="Cerrar sesión (conservar mis datos)";
$("#btnRepetirIntro").onclick=()=>{P.listo=false;iniciarIntro();};

/* ---------- Audio y medidas ---------- */
const VENT=new Float32Array(N).map((_,i)=>0.5-0.5*Math.cos(2*Math.PI*i/(N-1)));
const REV=(()=>{const r=new Uint16Array(N),b=Math.log2(N);for(let i=0;i<N;i++){let x=0;for(let j=0;j<b;j++)if(i&(1<<j))x|=1<<(b-1-j);r[i]=x;}return r;})();
function fft(re,im){
  for(let i=0;i<N;i++){const j=REV[i];if(j>i){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
  for(let l=2;l<=N;l<<=1){const a=-2*Math.PI/l,wr=Math.cos(a),wi=Math.sin(a);
    for(let i=0;i<N;i+=l){let cr=1,ci=0;for(let k=0;k<l/2;k++){
      const u=i+k,v=i+k+l/2,tr=re[v]*cr-im[v]*ci,ti=re[v]*ci+im[v]*cr;
      re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;const t=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=t;}}}
}
const BORDES=Array.from({length:17},(_,i)=>100*Math.pow(7500/100,i/16));
function medir(f){
  const re=new Float32Array(N),im=new Float32Array(N),mag=new Float64Array(N/2);let frames=0;
  for(let s=0;s+N<=f.length;s+=512){
    for(let i=0;i<N;i++){re[i]=f[s+i]*VENT[i];im[i]=0;}
    fft(re,im);for(let k=0;k<N/2;k++)mag[k]+=re[k]*re[k]+im[k]*im[k];frames++;}
  const banda=new Float64Array(16);let tot=0,cen=0,pico=3;
  for(let k=3;k<N/2;k++){mag[k]/=Math.max(1,frames);const hz=k*SR/N;
    for(let b=0;b<16;b++)if(hz>=BORDES[b]&&hz<BORDES[b+1]){banda[b]+=mag[k];break;}
    tot+=mag[k];cen+=hz*mag[k];if(mag[k]>mag[pico])pico=k;}
  const env=[];for(let s=0;s+800<=f.length;s+=800){let e=0;for(let i=0;i<800;i++)e+=f[s+i]*f[s+i];env.push(Math.sqrt(e/800));}
  const mx=Math.max(...env,1e-9);let pulsos=0,sobre=0;
  env.forEach((v,i)=>{if(v>mx*0.5){sobre++;if(i===0||env[i-1]<=mx*0.5)pulsos++;}});
  const g=(a,b)=>{let s=0;for(let k=3;k<N/2;k++){const hz=k*SR/N;if(hz>=a&&hz<b)s+=mag[k];}return tot?+(s/tot).toFixed(2):0;};
  return {
    vec:Array.from(banda).map(v=>Math.log10(v+1e-9)),
    medidas:{nivel_maximo:+mx.toFixed(3),duracion_fuerte_s:+(sobre*0.05).toFixed(2),pulsos,
      frecuencia_dominante_hz:Math.round(pico*SR/N),frecuencia_media_hz:Math.round(tot?cen/tot:0),
      energia_grave_menos_500hz:g(0,500),energia_media_500_2000hz:g(500,2000),energia_aguda_mas_2000hz:g(2000,9000)}};
}
function pearson(a,b){const n=a.length,ma=a.reduce((x,y)=>x+y)/n,mb=b.reduce((x,y)=>x+y)/n;let s=0,va=0,vb=0;
  for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;s+=x*y;va+=x*x;vb+=y*y;}return s/Math.sqrt(va*vb||1);}
function buscarMio(vec){
  let mejor=null,sc=0;
  for(const m of misSonidos){
    const c=pearson(vec,m.vec);
    if(c>sc){
      sc=c;
      mejor=m;
    }
  }
  return sc>=0.93
    ? {sonido:mejor,similitud:+sc.toFixed(3)}
    : null;
}
/* ---------- Micrófono ---------- */
async function pedirWL(){try{wl=await navigator.wakeLock.request("screen");}catch(e){}}
document.addEventListener("visibilitychange",()=>{if(activo&&document.visibilityState==="visible")pedirWL();});
async function iniciar(){
  err("");
  if(!window.isSecureContext){err("El micrófono necesita https. En el celular abre la dirección https del túnel (ver README).");return;}
  try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});}
  catch(e){err("No se pudo usar el micrófono. Permite el acceso o usa los botones de prueba en Perfil.");return;}
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  fuente=ctx.createMediaStreamSource(stream);proc=ctx.createScriptProcessor(4096,1,1);
  const ratio=ctx.sampleRate/SR;resto=0;
  proc.onaudioprocess=e=>{
    const d=e.inputBuffer.getChannelData(0);let s=0;for(let i=0;i<d.length;i++)s+=d[i]*d[i];
    const rms=Math.sqrt(s/d.length);
    for(;resto<d.length;resto+=ratio){ring[total%RING]=d[Math.floor(resto)];total++;}
    resto-=d.length;procesarNivel(rms);
  };
  fuente.connect(proc);proc.connect(ctx.destination);
  activo=true;pedirWL();setBoton();$("#txtEstado").textContent="Escuchando…";
}
function parar(){
  activo=false;captura=null;
  try{proc.disconnect();fuente.disconnect();stream.getTracks().forEach(t=>t.stop());ctx.close();wl&&wl.release();}catch(e){}
  setBoton();$("#txtEstado").textContent="Detenido";$("#nivel i").style.width="0";
}
function setBoton(){const b=$("#btnIniciar");b.setAttribute("aria-pressed",activo);$("#txtOrbe").textContent=activo?"Detener":"Empezar a escuchar";}
$("#btnIniciar").onclick=()=>activo?parar():iniciar();

function procesarNivel(rms){
  $("#nivel i").style.width=Math.min(100,rms*400)+"%";
  const sens=+$("#sens").value,factor=[0,5,4,3.2,2.6,2.1][sens],minimo=[0,.04,.03,.02,.014,.01][sens];
  if(captura){if(total>=captura.fin){const c=captura;captura=null;c.fn?c.fn(c):terminarCaptura(c);}return;}
  if(rms>Math.max(minimo,piso*factor)&&Date.now()>bloqueadoHasta){
    captura={ini:total-Math.floor(SR*0.6),fin:total+SR*(modo==="conv"?6:3),modo};
    $("#txtEstado").textContent=modo==="conv"?"Escuchando voz…":"Sonido fuerte, analizando…";
  }else piso=piso*0.95+rms*0.05;
}
function extraer(ini,fin){const n=fin-ini,out=new Float32Array(n);for(let i=0;i<n;i++)out[i]=ring[((ini+i)%RING+RING)%RING];return out;}
function aWav(f){
  const b=new ArrayBuffer(44+f.length*2),v=new DataView(b);
  const w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i));};
  w(0,"RIFF");v.setUint32(4,36+f.length*2,true);w(8,"WAVEfmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,SR,true);v.setUint32(28,SR*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,"data");v.setUint32(40,f.length*2,true);
  for(let i=0;i<f.length;i++){const s=Math.max(-1,Math.min(1,f[i]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true);}
  let bin="";const u=new Uint8Array(b);for(let i=0;i<u.length;i+=8192)bin+=String.fromCharCode.apply(null,u.subarray(i,i+8192));
  return btoa(bin);
}

/* ---------- Cámara ---------- */
async function camOn(){
  if(camStream)return true;
  if(!window.isSecureContext){err("La cámara necesita https (ver README).");return false;}
  try{camStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:960}}});}
  catch(e){err("No se pudo usar la cámara. Permite el acceso en el navegador.");return false;}
  document.querySelectorAll("video.cam").forEach(v=>{v.srcObject=camStream;v.hidden=false;v.play().catch(()=>{});});
  $("#btnCamVer").textContent="Apagar cámara";return true;
}
function camOff(){
  if(camStream)camStream.getTracks().forEach(t=>t.stop());camStream=null;
  document.querySelectorAll("video.cam").forEach(v=>{v.srcObject=null;v.hidden=true;});
  $("#btnCamVer").textContent="Encender cámara";camCtx=false;
  $("#btnCamCtx").setAttribute("aria-pressed",false);$("#btnCamCtx").textContent="Cámara de contexto: apagada";
}
function fotoDe(fuente,w,h){
  const k=Math.min(1,640/Math.max(w,h)),c=document.createElement("canvas");c.width=Math.round(w*k);c.height=Math.round(h*k);
  c.getContext("2d").drawImage(fuente,0,0,c.width,c.height);return c.toDataURL("image/jpeg",0.6).split(",")[1];
}
function fotoActual(){const v=[$("#vidVer"),$("#vidEsc")].find(x=>camStream&&x.videoWidth);return v?fotoDe(v,v.videoWidth,v.videoHeight):null;}
$("#btnCamCtx").onclick=async()=>{
  if(camCtx){camOff();return;}
  if(await camOn()){camCtx=true;$("#btnCamCtx").setAttribute("aria-pressed",true);$("#btnCamCtx").textContent="Cámara de contexto: encendida";}
};
$("#btnCamVer").onclick=()=>camStream?camOff():camOn();
async function explicarFoto(b64){
  const box=$("#resVer");box.hidden=false;box.textContent="Mirando…";
  try{const r=await post("/api/ver",{imagen_b64:b64,pregunta:$("#preguntaVer").value,motor:P.motor});
    box.textContent=r.descripcion+(r.texto_visible?"\n\nTexto: "+r.texto_visible:"")+"\n("+(ETQ[r.motor]||r.motor)+")";
    if(r.alerta&&navigator.vibrate)navigator.vibrate(HAP.llamado);err("");}
  catch(e){box.textContent=e.message;}
}
$("#btnExplicar").onclick=()=>{const f=fotoActual();if(f)explicarFoto(f);else $("#archivo").click();};
$("#archivo").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{const bm=await createImageBitmap(file);explicarFoto(fotoDe(bm,bm.width,bm.height));}catch(x){err("No se pudo leer la foto.");}
  e.target.value="";
};

/* ---------- Análisis de cada clip ---------- */
async function terminarCaptura(c){
  bloqueadoHasta=Date.now()+(c.modo==="conv"?800:3500);
  const clip=extraer(c.ini,c.fin),nombre=P.nombre,motor=P.motor;

  try{
    if(c.modo==="conv"){
      if(motor==="gemma")throw new Error("Gemma no puede transcribir audio. Elige «Gemma primero» o «Solo Gemini» en Perfil.");
      envios.push(Date.now());mostrarCuota();
      const r=await post("/api/transcribir",{audio_b64:aWav(clip),nombre});
      if(r.texto){
        transcripcion.push(r.texto);
        if(transcripcion.length>500)transcripcion=transcripcion.slice(-500);
        guardar(TK,transcripcion);
        $("#conv").textContent=transcripcion.join("\n");
        $("#conv").scrollTop=1e6;
      }
    }else{
      const {vec,medidas}=medir(clip);
      const coincidencia=motor!=="gemini"?buscarMio(vec):null;

      try{
        envios.push(Date.now());mostrarCuota();

        const r=await post("/api/analizar",{
          audio_b64:aWav(clip),
          nombre,
          motor,
          medidas,
          imagen_b64:camCtx?fotoActual():null
        });

        if(coincidencia){
          r.coincidencia_personal={
            nombre:coincidencia.sonido.nombre,
            categoria:coincidencia.sonido.cat,
            similitud:coincidencia.similitud
          };
          r.nota=(r.nota?r.nota+" ":"")+
            "También se encontró una coincidencia con un sonido personalizado.";
        }
        registrar(r);
        if(r.importante)alertar(r);
        err(r.nota||"");

      }catch(error){
        if(!coincidencia)throw error;

        const r={
          sonido:coincidencia.sonido.nombre,
          categoria:coincidencia.sonido.cat,
          importante:true,
          mensaje:"Coincidencia local; no se pudo consultar la IA.",
          motor:"local",
          confianza:"media"
        };

        registrar(r);
        alertar(r);
        err("Sin conexión con la IA. Se conservó el reconocimiento local.");
      }
    }
  }catch(e){
    err(e.message);
  }
  if(activo)$("#txtEstado").textContent="Escuchando…";
}

/* ---------- Registro, historial y alertas ---------- */
const hora=t=>new Date(t||Date.now()).toLocaleTimeString("es-PE",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
function itemLista(e){
  const li=document.createElement("li");
  li.className=e.categoria;

  const detalles=[
    e.resultado_gemini
      ? `<p><strong>Gemini:</strong> ${esc(JSON.stringify(e.resultado_gemini))}</p>`
      : "",
    e.resultado_gemma
      ? `<p><strong>Gemma:</strong> ${esc(JSON.stringify(e.resultado_gemma))}</p>`
      : "",
    e.coinciden!==null&&e.coinciden!==undefined
      ? `<p><strong>Coincidencia:</strong> ${e.coinciden?"Ambos modelos coinciden":"Los modelos discrepan"}</p>`
      : "",
    e.coincidencia_personal
      ? `<p><strong>Sonido personalizado:</strong> ${esc(e.coincidencia_personal.nombre)} (${Math.round(e.coincidencia_personal.similitud*100)}% de similitud)</p>`
      : "",
    e.nota
      ? `<p>${esc(e.nota)}</p>`
      : "",
    e.contexto_visual
      ? `<p>Se ve: ${esc(e.contexto_visual)}</p>`
      : ""
  ].filter(Boolean).join("");
  li.innerHTML=`
    <strong>${esc(e.sonido)}${e.importante?"":" (sin importancia)"}</strong>
    <small>${hora(e.ts)}</small>
    ${e.simulado?"<span class='chip'>simulado</span>":chip(e.motor)}
    ${detalles?`<details><summary>Ver análisis de IA</summary>${detalles}</details>`:""}
  `;
  return li;
}
function registrar(r){
  const e={
    ts:Date.now(),
    sonido:String(r.sonido||"Sonido").slice(0,60),
    categoria:r.categoria||"otro",
    importante:!!r.importante,
    confianza:r.confianza||"",
    contexto_visual:r.contexto_visual||"",
    motor:r.motor||"",
    simulado:!!r.simulado,
    coincidencia_personal:r.coincidencia_personal||null,
    coinciden:r.coinciden??null,
    resultado_gemini:r.resultado_gemini||null,
    resultado_gemma:r.resultado_gemma||null,
    nota:r.nota||""
  };
  eventos.push(e);
  if(eventos.length>200)eventos=eventos.slice(-200);
  guardar(HK,eventos);
  pintarRecientes();
  if(!$("#t-dia").hidden)pintarDia();
}
function pintarRecientes(){
  const ul=$("#recientes");ul.innerHTML="";
  if(!eventos.length){ul.innerHTML="<li><small>Aún no se detectó ningún sonido.</small></li>";return;}
  eventos.slice(-3).reverse().forEach(e=>ul.appendChild(itemLista(e)));
}
function esHoy(ts){return new Date(ts).toDateString()===new Date().toDateString();}
function pintarDia(){
  const hoy=eventos.filter(e=>esHoy(e.ts)),imp=hoy.filter(e=>e.importante);
  const cuenta={};hoy.forEach(e=>cuenta[e.categoria]=(cuenta[e.categoria]||0)+1);
  const top=Object.entries(cuenta).sort((a,b)=>b[1]-a[1])[0];
  $("#stats").innerHTML=`<div class="stat"><b>${hoy.length}</b><span>sonidos hoy</span></div><div class="stat"><b>${imp.length}</b><span>importantes</span></div><div class="stat"><b>${top?esc(NOMBRE_CAT[top[0]]):"—"}</b><span>más frecuente</span></div>`;
  const fl=$("#filtros");fl.innerHTML="";
  ["todos","peligro","llamado","calle","casa","voz","otro"].forEach(c=>{
    const b=document.createElement("button");b.className="sec";b.setAttribute("aria-pressed",filtro===c);
    b.textContent=c==="todos"?"Todos":NOMBRE_CAT[c];b.onclick=()=>{filtro=c;pintarDia();};fl.appendChild(b);});
  const ul=$("#historial");ul.innerHTML="";
  const lista=eventos.filter(e=>filtro==="todos"||e.categoria===filtro).slice().reverse();
  if(!lista.length){ul.innerHTML="<li><small>No hay sonidos para mostrar.</small></li>";return;}
  lista.slice(0,60).forEach(e=>{const li=itemLista(e);if(!esHoy(e.ts)){li.querySelector("small").textContent=new Date(e.ts).toLocaleDateString("es-PE")+" "+hora(e.ts);}ul.appendChild(li);});
}
$("#btnBorrarHist").onclick=()=>{if(!eventos.length||!confirm("¿Borrar todo el historial de sonidos?"))return;eventos=[];guardar(HK,eventos);pintarRecientes();pintarDia();$("#informe").hidden=true;};
const resumenEvento=e=>({hora:hora(e.ts),sonido:e.sonido,categoria:e.categoria,importante:e.importante,contexto_visual:e.contexto_visual});
$("#btnInforme").onclick=async()=>{
  const box=$("#informe");box.hidden=false;box.textContent="Preparando informe…";
  try{const r=await post("/api/informe",{eventos:eventos.filter(e=>esHoy(e.ts)&&!e.simulado).map(resumenEvento),motor:P.motor});
    box.textContent=[r.resumen,r.destacados.length?"\nPara revisar:\n• "+r.destacados.join("\n• "):"",r.patron?"\nPatrón: "+r.patron:"","("+(ETQ[r.motor]||r.motor)+")"].filter(Boolean).join("\n");}
  catch(e){box.textContent=e.message;}
};
let ocultar;
function alertar(r){
  const a=$("#alerta"),duda=r.confianza==="baja"?" · no estoy seguro":"";
  a.style.background=COL[r.categoria]||COL.otro;
  a.querySelector(".gran").textContent=r.sonido;
  a.querySelector(".peq").textContent=[r.mensaje,r.contexto_visual?"Se ve: "+r.contexto_visual:"",(duda+(r.motor&&!r.simulado?" · "+(ETQ[r.motor]||r.motor):"")).replace(/^ · /,""),"toca para cerrar"].filter(Boolean).join(" · ");
  a.classList.remove("flash");void a.offsetWidth;a.classList.add("on","flash");
  if(navigator.vibrate)navigator.vibrate(HAP[r.categoria]||HAP.otro);
  clearTimeout(ocultar);ocultar=setTimeout(()=>a.classList.remove("on"),8000);
}
$("#alerta").onclick=()=>$("#alerta").classList.remove("on");
document.querySelectorAll("[data-sim]").forEach(b=>b.onclick=()=>{
  const [categoria,sonido,mensaje]=b.dataset.sim.split("|"),r={categoria,sonido,importante:true,simulado:true,mensaje:mensaje+" (simulación)"};
  registrar(r);alertar(r);
});

/* ---------- Hablar ---------- */
const FRASES=["Soy una persona sorda. ¿Puedes escribirme?","Por favor, habla despacio y de frente.","Necesito ayuda, por favor.","Gracias.","¿Cuánto cuesta?","¿Puedes repetirlo por escrito?"];
FRASES.forEach(f=>{const b=document.createElement("button");b.className="sec";b.textContent=f;b.onclick=()=>{$("#textoHablar").value=f;};$("#frases").appendChild(b);});
$("#btnHablar").onclick=()=>{
  const t=$("#textoHablar").value.trim();if(!t||!("speechSynthesis" in window)){err("No se pudo usar la voz de este navegador.");return;}
  const u=new SpeechSynthesisUtterance(t);u.lang="es-PE";const v=speechSynthesis.getVoices().find(x=>x.lang.startsWith("es"));if(v)u.voice=v;
  speechSynthesis.cancel();speechSynthesis.speak(u);
};
$("#btnGrande").onclick=()=>{const t=$("#textoHablar").value.trim();if(!t)return;$("#grande .gran").textContent=t;$("#grande").classList.add("on");};
$("#grande").onclick=()=>$("#grande").classList.remove("on");

/* ---------- Pedir ayuda (el usuario revisa y envía) ---------- */
$("#btnSOS").onclick=()=>{
  const hoja=$("#hoja"),dentro=hoja.querySelector(".hoja-in");
  const base=`Hola, soy ${P.nombre||"una persona"}. Soy sorda y necesito ayuda. Por favor escríbeme por mensaje.`;
  let ubic="";
  dentro.innerHTML=`<h2>Pedir ayuda</h2>
    <p class="ayuda">Revisa el mensaje y elige a quién enviarlo. No se envía nada por sí sola, y esta función no llama a emergencias.</p>
    <textarea id="sosTexto" aria-label="Mensaje">${esc(base)}</textarea>
    <label class="campo" style="margin:0 0 6px"><input type="checkbox" id="sosUbic"> Incluir mi ubicación</label>
    <p id="sosMsg" class="ayuda"></p><div id="sosLista"></div>
    <div class="fila" style="margin-top:12px"><button class="sec" id="sosCerrar">Cerrar</button></div>`;
  const pintar=()=>{
    const texto=$("#sosTexto").value+(ubic?"\nMi ubicación: "+ubic:""),lista=$("#sosLista");lista.innerHTML="";
    if(!P.contactos.length){lista.innerHTML='<p class="ayuda">No tienes contactos de confianza. Agrégalos en Perfil.</p>';}
    P.contactos.forEach(c=>{const a=document.createElement("a");a.className="btn";a.target="_blank";a.rel="noopener";
      a.href="https://wa.me/51"+c.tel+"?text="+encodeURIComponent(texto);a.textContent="WhatsApp a "+c.nombre;lista.appendChild(a);});
    if(navigator.share){const b=document.createElement("button");b.className="sec";b.style.marginTop="8px";b.style.width="100%";b.textContent="Compartir de otra forma…";
      b.onclick=()=>navigator.share({text:texto}).catch(()=>{});lista.appendChild(b);}
  };
  $("#sosTexto").oninput=pintar;
  $("#sosUbic").onchange=e=>{
    if(!e.target.checked){ubic="";$("#sosMsg").textContent="";return pintar();}
    if(!navigator.geolocation){$("#sosMsg").textContent="Este navegador no da la ubicación.";e.target.checked=false;return;}
    $("#sosMsg").textContent="Buscando tu ubicación…";
    navigator.geolocation.getCurrentPosition(p=>{ubic=`https://maps.google.com/?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`;$("#sosMsg").textContent="Ubicación añadida.";pintar();},
      ()=>{$("#sosMsg").textContent="No se pudo obtener la ubicación. Revisa el permiso.";e.target.checked=false;},{timeout:10000,maximumAge:60000});
  };
  $("#sosCerrar").onclick=()=>{hoja.hidden=true;};
  hoja.onclick=e=>{if(e.target===hoja)hoja.hidden=true;};
  pintar();hoja.hidden=false;
};

/* ---------- Perfil: contactos y Mis sonidos ---------- */
function mostrarCorreoCuenta(){
  const boton=$("#btnSalir");if(!boton)return;
  let el=$("#correoCuenta");
  if(!el){
    el=document.createElement("p");el.id="correoCuenta";el.className="ayuda";
    boton.parentElement.insertBefore(el,boton);
  }
  el.textContent=usuarioFirebase?.email?("Sesión iniciada como "+usuarioFirebase.email):"Sesión iniciada";
}
function pintarPerfil(){
  mostrarCorreoCuenta();
  $("#pNombre").textContent=P.nombre||"Sin nombre";$("#avatar").textContent=(P.nombre||"?").trim().charAt(0).toUpperCase()||"?";
  const ul=$("#listaContactos");ul.innerHTML="";
  if(!P.contactos.length)ul.innerHTML="<li><small>Aún no agregaste contactos.</small></li>";
  P.contactos.forEach((c,i)=>{const li=document.createElement("li");li.innerHTML=`<strong>${esc(c.nombre)}</strong> <small>+51 ${esc(c.tel)}</small> <button class="sec" style="padding:4px 10px;margin-left:auto">Quitar</button>`;
    li.querySelector("button").onclick=()=>{P.contactos.splice(i,1);guardarPerfil();pintarPerfil();};ul.appendChild(li);});
  pintarMios();
}
$("#btnAddContacto").onclick=()=>{
  const n=$("#cNombre").value.trim().slice(0,40),t=telOk($("#cTel").value);
  if(!n||!t){err("Escribe un nombre y un celular de 9 dígitos que empiece con 9.");return;}
  if(P.contactos.length>=3){err("Puedes guardar hasta 3 contactos.");return;}
  err("");P.contactos.push({nombre:n,tel:t});guardarPerfil();$("#cNombre").value="";$("#cTel").value="";pintarPerfil();
};
function pintarMios(){
  const ul=$("#misSonidos");ul.innerHTML="";
  if(!misSonidos.length){ul.innerHTML="<li><small>Aún no guardaste ninguno.</small></li>";return;}
  misSonidos.forEach((m,i)=>{const li=document.createElement("li");li.className=m.cat;
    li.innerHTML=`<strong>${esc(m.nombre)}</strong> <button class="sec" style="padding:4px 10px;margin-left:auto">Borrar</button>`;
    li.querySelector("button").onclick=()=>{misSonidos.splice(i,1);guardarMios();};ul.appendChild(li);});
}
function guardarMios(){guardar(MK,misSonidos);pintarMios();}
$("#btnEnsenar").onclick=()=>{
  const nombre=$("#nuevoNombre").value.trim();
  if(!nombre){err("Escribe un nombre para el sonido.");return;}
  if(!activo){err("Primero pulsa «Empezar a escuchar» en la pestaña Escuchar.");return;}
  if(captura){err("Espera a que termine el análisis actual.");return;}
  err("");$("#btnEnsenar").disabled=true;$("#txtEstado").textContent="Haz el sonido ahora… (3 s)";
  captura={ini:total,fin:total+SR*3,fn:c=>{
    const {vec,medidas}=medir(extraer(c.ini,c.fin));
    if(medidas.nivel_maximo<0.02)err("Casi no se oyó nada. Acércate y repite.");
    else{misSonidos.push({nombre,cat:$("#nuevoCat").value,vec});guardarMios();$("#nuevoNombre").value="";}
    $("#btnEnsenar").disabled=false;$("#txtEstado").textContent="Escuchando…";bloqueadoHasta=Date.now()+1500;}};
};

/* ---------- Resumen y preguntas ---------- */
$("#btnResumir").onclick=async()=>{
  const box=$("#resumen");box.hidden=false;box.textContent="Resumiendo…";
  try{const r=await post("/api/resumir",{texto:transcripcion.join("\n"),motor:P.motor});box.textContent=r.resumen+"\n("+(ETQ[r.motor]||r.motor)+")";}
  catch(e){box.textContent=e.message;}
};
$("#btnLimpiar").onclick=()=>{if(!confirm("¿Borrar la transcripción guardada de esta cuenta y de este dispositivo?"))return;transcripcion=[];guardar(TK,transcripcion);$("#conv").textContent="";$("#resumen").hidden=true;};
async function preguntar(){
  const q=$("#pregunta").value.trim();if(!q)return;
  const chat=$("#chat");chat.querySelector(".ayuda")?.remove();$("#pregunta").value="";
  const p=document.createElement("p");p.className="yo";p.textContent=q;chat.appendChild(p);
  const r=document.createElement("p");r.textContent="Pensando…";chat.appendChild(r);chat.scrollTop=chat.scrollHeight;
  try{const j=await post("/api/preguntar",{pregunta:q,eventos:eventos.slice(-25).map(resumenEvento),conversacion:transcripcion.join("\n"),motor:P.motor});r.textContent=j.respuesta+" ("+(ETQ[j.motor]||j.motor)+")";}
  catch(e){r.textContent=e.message;}
  chat.scrollTop=chat.scrollHeight;
}
$("#btnPreguntar").onclick=preguntar;$("#pregunta").onkeydown=e=>{if(e.key==="Enter")preguntar();};

arrancar();
