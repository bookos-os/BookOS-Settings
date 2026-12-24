// Native BookOS controls. Only keys implemented by the compositor are exposed.
import {tauriInvoke,getAssetUrl,appIconUrl,esc,renderHeader,renderCard,renderRowItem,renderToggle,setupToggle,toast,renderSkeleton,renderInfoItem,promptSudo,invokeWithAuth,renderServiceError,_tr,popoverSelect,renderSection,renderNavRow,getSetting,setSetting,chevron} from './_common.js';
import {getLang} from '../i18n.js';
import {ico} from './iconos.js';
const config=async()=>JSON.parse(await tauriInvoke('bookos_get_config'));
const parseServiceResult=raw=>{
    const value=typeof raw==='string'?JSON.parse(raw):raw;
    if(value?.ok===false)throw new Error(value.error||'Servicio BookOS no disponible');
    return value;
};
async function save(value,restart=false){
    await tauriInvoke('bookos_apply_config',{config:value});
    toast(restart?'Guardado. Se aplicará al volver a iniciar sesión.':'Guardado');
}
// Los widgets que el compositor sabe poner en la barra superior (los nombres
// son los de `widgets_disponibles` de GetConfig) y cómo se llaman aquí.
const WIDGETS_BARRA={
    escritorios:['Escritorios','Los puntos del escritorio activo'],
    privacidad:['Privacidad','Indicadores de micrófono, cámara y pantalla'],
    bateria:['Batería','Carga y tiempo restante'],
    'bateria-simple':['Batería (trazo simple)','La misma, con el icono de los demás widgets'],
    bluetooth:['Bluetooth',''],
    red:['Redes',''],
    volumen:['Volumen',''],
    brillo:['Brillo',''],
    usuarios:['Usuarios','Cambio rápido de cuenta'],
    notificaciones:['Notificaciones','La campana'],
    control:['Centro de control',''],
    reloj:['Reloj','Fecha y hora'],
    monitor:['Monitor del sistema','CPU, memoria y temperatura'],
    trafico:['Tráfico de red','Bajada y subida'],
    consumo:['Consumo','Vatios que gasta o carga la batería']
};
// Las piezas con las que la barra compone cada widget, copiadas de
// bookos-desktop/crates/bookos-shell/assets/iconos (panel/, monitor y
// bateria-50) y montadas como en src/widgets: lo apagado va al 28 % (TENUE).
// Los de iconos.js no valen aquí: comparten familia, pero el altavoz, el Wi-Fi
// y el chip son otros dibujos.
const pieza=d=>`<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${d}</svg>`;
const ICONO_WIDGET={
    escritorios:pieza(`<rect x="2.3" y="3.3" width="19.4" height="13.4" rx="4" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 17v3.7M8.2 20.7h7.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`)+'<span class="pw-txt">1</span>',
    privacidad:pieza(`<path d="M13.50 4.96A7.2 7.2 0 0 1 18.85 14.22" stroke="#FF9F0A" stroke-width="3.6" stroke-linecap="round"/><path d="M17.35 16.82A7.2 7.2 0 0 1 6.65 16.82" stroke="#30D158" stroke-width="3.6" stroke-linecap="round"/><path d="M5.15 14.22A7.2 7.2 0 0 1 10.50 4.96" stroke="#BF5AF2" stroke-width="3.6" stroke-linecap="round"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>`),
    // El cuerpo y la punta, con las medidas de pastilla_svg (widgets/bateria.rs).
    bateria:`<span class="pw-rayo"><svg viewBox="2 1 12 14" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M9.58 1.077a.75.75 0 0 1 .405.82L9.165 6h4.085a.75.75 0 0 1 .567 1.241l-6.5 7.5a.75.75 0 0 1-1.302-.638L6.835 10H2.75a.75.75 0 0 1-.567-1.241l6.5-7.5a.75.75 0 0 1 .897-.182Z" clip-rule="evenodd"/></svg></span><span class="pw-pila"><svg viewBox="0 0 33 20" aria-hidden="true"><clipPath id="pw-cuerpo"><rect x="1" y="2.5" width="28.5" height="15" rx="4.5"/></clipPath><rect x="1" y="2.5" width="28.5" height="15" rx="4.5" fill="currentColor" fill-opacity=".28"/><rect x="1" y="2.5" width="22.8" height="15" fill="#7dff9b" clip-path="url(#pw-cuerpo)"/><rect x="30.4" y="7.5" width="1.8" height="5" rx=".9" fill="currentColor" fill-opacity=".4"/></svg><b>80</b></span>`,
    'bateria-simple':pieza(`<clipPath id="pw-bateria-50"><rect x="1" y="6.75" width="19.95" height="10.5" rx="3.15"/></clipPath><rect x="1" y="6.75" width="19.95" height="10.5" rx="3.15" fill="currentColor" fill-opacity=".28"/><rect x="1" y="6.75" width="9.97" height="10.5" fill="currentColor" clip-path="url(#pw-bateria-50)"/><rect x="21.8" y="10.25" width="1.3" height="3.5" rx=".65" fill="currentColor" fill-opacity="0.4"/>`),
    bluetooth:pieza(`<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`),
    red:pieza(`<circle cx="12" cy="18.6" r="2" fill="currentColor"/><path d="M7.9 14.6a5.8 5.8 0 0 1 8.2 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.6 11.3a10.5 10.5 0 0 1 14.8 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M1.4 8a15 15 0 0 1 21.2 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`),
    volumen:pieza(`<path d="M3 9.2c0-.7.5-1.2 1.2-1.2H7l4.4-3.9c.6-.5 1.6-.1 1.6.7v14.4c0 .8-1 1.2-1.6.7L7 16H4.2c-.7 0-1.2-.5-1.2-1.2z" fill="currentColor"/><path d="M15.6 9.6a3.4 3.4 0 0 1 0 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M18.1 7.2a6.8 6.8 0 0 1 0 9.6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><g opacity=".28"><path d="M20.6 4.8a10.2 10.2 0 0 1 0 14.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></g>`),
    brillo:pieza(`<circle cx="12" cy="12" r="6.6" fill="currentColor"/><path d="M12 1.8v1.4M12 20.8v1.4M1.8 12h1.4M20.8 12h1.4M4.8 4.8l1 1M18.2 18.2l1 1M4.8 19.2l1-1M18.2 5.8l1-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>`),
    usuarios:pieza(`<mask id="pw-usuario"><rect width="24" height="24" fill="#fff"/><circle cx="12" cy="9.4" r="3.3" fill="#000000"/><path d="M5.9 18.2c1.2-2.6 3.5-3.9 6.1-3.9s4.9 1.3 6.1 3.9a8.6 8.6 0 0 1-12.2 0z" fill="#000000"/></mask><circle mask="url(#pw-usuario)" cx="12" cy="12" r="10" fill="currentColor"/>`),
    notificaciones:pieza(`<path d="M12 2.5a6.3 6.3 0 0 0-6.3 6.3v4.4l-1.6 2.6c-.4.7.1 1.6.9 1.6h14c.8 0 1.3-.9.9-1.6l-1.6-2.6V8.8A6.3 6.3 0 0 0 12 2.5z" fill="currentColor"/><path d="M9.4 19.2a2.7 2.7 0 0 0 5.2 0z" fill="currentColor"/>`),
    control:pieza(`<mask id="pw-control"><rect width="24" height="24" fill="#fff"/><rect x="4.5" y="5.5" width="15" height="5" rx="2.5" fill="#000000"/><rect x="4.5" y="13.5" width="9" height="5" rx="2.5" fill="#000000"/></mask><rect mask="url(#pw-control)" x="1.5" y="2" width="21" height="20" rx="5.5" fill="currentColor"/>`),
    // d/M/yy H:mm sin ceros delante, el formato de reloj.rs.
    reloj:`<span class="pw-txt">${(f=>`${f.getDate()}/${f.getMonth()+1}/${String(f.getFullYear()%100).padStart(2,'0')} ${f.getHours()}:${String(f.getMinutes()).padStart(2,'0')}`)(new Date())}</span>`,
    monitor:pieza(`<path d="M8 1.5v2.5M8 20v2.5M1.5 8h2.5M20 8h2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12 1.5v2.5M12 20v2.5M1.5 12h2.5M20 12h2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M16 1.5v2.5M16 20v2.5M1.5 16h2.5M20 16h2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><g opacity=".28"><rect x="5" y="5" width="14" height="14" rx="3.5" fill="currentColor"/></g><clipPath id="pw-chip-1"><rect x="5" y="5" width="14" height="14" rx="3.5"/></clipPath><rect clip-path="url(#pw-chip-1)" x="5" y="15.5" width="14" height="3.5" fill="currentColor"/>`)+'<span class="pw-txt">CPU 12%</span>',
    trafico:pieza(`<path d="M8 3v15M3.5 13.5 8 18l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><g opacity=".28"><path d="M16 21V6M11.5 10.5 16 6l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g>`)+'<span class="pw-txt">1,2 MB/s</span>',
    consumo:pieza(`<g opacity=".28"><path transform="translate(1.5 1) scale(1.45)" d="M9.58 1.077a.75.75 0 0 1 .405.82L9.165 6h4.085a.75.75 0 0 1 .567 1.241l-6.5 7.5a.75.75 0 0 1-1.302-.638L6.835 10H2.75a.75.75 0 0 1-.567-1.241l6.5-7.5a.75.75 0 0 1 .897-.182Z" fill="currentColor"/></g><clipPath id="pw-rayo-2"><path transform="translate(1.5 1) scale(1.45)" d="M9.58 1.077a.75.75 0 0 1 .405.82L9.165 6h4.085a.75.75 0 0 1 .567 1.241l-6.5 7.5a.75.75 0 0 1-1.302-.638L6.835 10H2.75a.75.75 0 0 1-.567-1.241l6.5-7.5a.75.75 0 0 1 .897-.182Z"/></clipPath><rect clip-path="url(#pw-rayo-2)" x="0" y="12.0" width="24" height="11.0" fill="currentColor"/>`)+'<span class="pw-txt">7,5 W</span>'
};
// Lo que deja ver cada superficie de cristal: `opacidad_material` de
// bookos-shell/src/tema.rs, que da a la barra, al dock y a los avisos un grosor
// distinto. Hay que mantenerlos a la par.
const opacidadesMaterial=nivel=>{
    const f=nivel/50;
    const opacidad=(media,minima)=>f<=1?1+(media-1)*f:media+(minima-media)*(f-1);
    return {'--material-barra':opacidad(0.68,0.48),'--material-dock':opacidad(0.72,0.48),'--material-aviso':opacidad(0.80,0.52)};
};
const estiloMaterial=nivel=>Object.entries(opacidadesMaterial(nivel)).map(([k,v])=>`${k}:${v}`).join(';');
// Menú y deslizador propios en vez de <select> e <input type=number>: el menú
// nativo de WebKitGTK es un GtkMenu sin tema y la casilla numérica sale blanca
// y corta decimales («0,0799» en la posición del reloj).
function select(key,label,value,values,subtitle=''){
    const current=values.find(([id])=>String(id)===String(value));
    const name=current?current[1]:String(value??'');
    return renderRowItem(label,subtitle,`<button type="button" class="bk-select" data-choice="${esc(key)}" data-options="${esc(JSON.stringify(values))}" data-value="${esc(value??'')}" title="${esc(name)}" aria-haspopup="listbox"><span>${esc(name)}</span></button>`);
}
// La temperatura se dice con palabras además de en kelvin: «4000 K» no le
// dice nada a casi nadie, «Cálida» sí. 6500 K es el blanco del panel.
const tono=v=>v<4000?'Muy cálida':v<5500?'Cálida':v<6300?'Algo cálida':v<=6700?'Neutra':'Fría';
const formats={px:v=>`${Math.round(v)} px`,pct:v=>`${Math.round(v*100)} %`,dec:v=>(Math.round(v*10)/10).toLocaleString(getLang(),{minimumFractionDigits:1}),k:v=>`${_tr(tono(v))} · ${v} K`,ms:v=>`${v} ms`,rep:v=>v===0?_tr('Apagada'):`${v} ${_tr('por segundo')}`};
function range(key,label,value,min,max,step,format){
    return `<div class="detail-item bk-slider-row"><div class="detail-texts"><span class="dt">${_tr(label)}</span><span class="ds">${formats[format](value)}</span></div><input class="bk-range" type="range" aria-label="${esc(_tr(label))}" data-config="${esc(key)}" data-format="${format}" min="${min}" max="${max}" step="${step}" value="${esc(value)}"></div>`;
}
// Selector numérico con flechas para valores enteros cortos (un paso de 1 a
// 10 %): un deslizador de 25 posiciones obligaba a puntería para algo que se
// ajusta de uno en uno. El <input> lleva `data-config` y `data-numero` para que
// `page()` lo guarde igual que a un deslizador; las flechas solo cambian su
// valor y avisan.
const FLECHA='<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="%D"/></svg>';
function stepper(key,label,sub,value,min,max,unidad='%'){
    const control=`<span class="bk-stepper" data-stepper="${esc(key)}"><input class="bk-stepper-num" type="number" inputmode="numeric" data-config="${esc(key)}" data-numero="1" min="${min}" max="${max}" step="1" value="${esc(value)}" aria-label="${esc(_tr(label))}"><span class="bk-stepper-u">${esc(unidad)}</span><span class="bk-stepper-flechas"><button type="button" class="bk-stepper-btn" data-sentido="1" tabindex="-1" aria-label="${esc(_tr('Subir el valor'))}">${FLECHA.replace('%D','M18 15l-6-6-6 6')}</button><button type="button" class="bk-stepper-btn" data-sentido="-1" tabindex="-1" aria-label="${esc(_tr('Bajar el valor'))}">${FLECHA.replace('%D','M6 9l6 6 6-6')}</button></span></span>`;
    return renderRowItem(label,sub,control);
}
// Las flechas de un selector: un paso por pulsación y, manteniendo, repetición
// tras 450 ms cada 90 ms. El guardado va con retraso para no mandar una orden
// al compositor por cada paso intermedio.
function cablearStepper(c){
    c.querySelectorAll('.bk-stepper').forEach(caja=>{
        const num=caja.querySelector('.bk-stepper-num');
        const min=Number(num.min),max=Number(num.max);
        const botones=[...caja.querySelectorAll('.bk-stepper-btn')];
        let guardar=null;
        const refrescar=()=>{
            const n=Number(num.value);
            botones.forEach(b=>{b.disabled=b.dataset.sentido==='1'?n>=max:n<=min;});
        };
        const paso=sentido=>{
            const n=Math.min(max,Math.max(min,(Number(num.value)||min)+sentido));
            if(n===Number(num.value))return;
            num.value=n;refrescar();
            clearTimeout(guardar);
            guardar=setTimeout(()=>num.dispatchEvent(new Event('change')),400);
        };
        let espera=null,repite=null;
        const parar=()=>{clearTimeout(espera);clearInterval(repite);};
        botones.forEach(b=>{
            const sentido=Number(b.dataset.sentido);
            b.addEventListener('pointerdown',e=>{
                if(e.button!==0)return;
                paso(sentido);
                espera=setTimeout(()=>{repite=setInterval(()=>{paso(sentido);if(b.disabled)parar();},90);},450);
            });
            // Con teclado el clic llega sin puntero (detail 0); con ratón ya se
            // contó en pointerdown.
            b.addEventListener('click',e=>{if(e.detail===0)paso(sentido);});
        });
        ['pointerup','pointercancel','pointerleave'].forEach(ev=>caja.addEventListener(ev,parar));
        window.addEventListener('blur',parar);
        num.addEventListener('input',refrescar);
        refrescar();
    });
}
// Relleno desde el centro cuando el rango cruza el cero (balance, velocidad):
// relleno desde la izquierda se lee como «cuánto», no como «hacia dónde».
function fillRange(el){
    const min=Number(el.min),max=Number(el.max),pct=(el.value-min)/(max-min)*100,from=min<0&&max>0?-min/(max-min)*100:0;
    el.style.setProperty('--from',`${Math.min(from,pct)}%`);
    el.style.setProperty('--to',`${Math.max(from,pct)}%`);
}
// Tiempos en segundos para el compositor, pero en pasos humanos en la UI. Un
// valor puesto a mano en el TOML que no esté en la lista se añade tal cual
// para no mostrar una opción que no es la real.
function duration(key,label,value,steps){
    const name=v=>v===0?'Nunca':v<60?`${v} s`:v%3600===0?`${v/3600} h`:`${Math.round(v/60)} min`;
    const list=steps.includes(value)?steps:[...steps,value].sort((a,b)=>a-b);
    return select(key,label,value,list.map(v=>[v,name(v)]));
}
function toggle(key,label,value,subtitle=''){
    // data-custom: sin él setupToggle sustituye el subtítulo por «Activado».
    return renderRowItem(label,subtitle,renderToggle(key,!!value)).replace('class="ds"','class="ds" data-custom="1"');
}
// Una página larga de filas sueltas no se lee: build puede devolver grupos
// [título, filas] y cada uno sale en su tarjeta.
const cards=items=>Array.isArray(items[0])?items.map(([t,rows])=>(t?renderSection(t):'')+renderCard(rows)).join(''):renderCard(items);
async function page(c,title,build,restart=false){
    c.innerHTML=renderHeader(title)+renderSkeleton(2);
    try{
        const data=await config();
        c.innerHTML=renderHeader(title)+(restart?renderInfoItem('Estos cambios se aplicarán al volver a iniciar sesión.'):'')+cards(build(data));
        const store=async(key,value)=>{
            await save({[key]:value},restart||key==='escritorios');data[key]=value;
            // El compositor aplica la recarga de forma asíncrona.
            if(key.startsWith('tema'))setTimeout(()=>window.refrescarTema?.(),300);
        };
        c.querySelectorAll('[data-config]').forEach(el=>{
            const percent=el.closest('.bk-slider-row')?.querySelector('.ds');
            if(el.classList.contains('bk-range')){
                fillRange(el);
                el.addEventListener('input',()=>{fillRange(el);percent.textContent=formats[el.dataset.format](Number(el.value));});
            }
            // El valor a recuperar si el guardado falla es el último que se
            // aceptó, no `data[key]`: si el compositor no trae la clave (uno
            // más viejo que esta página) es `undefined` y el deslizador
            // saltaba al centro del rango.
            let aceptado=el.value;
            el.addEventListener('change',async()=>{
                const key=el.dataset.config;
                // Un número escrito a mano puede salirse del rango o venir
                // vacío: se recorta, o se vuelve al último valor bueno.
                if(el.dataset.numero){
                    const n=Math.round(Number(el.value));
                    el.value=Number.isFinite(n)&&el.value!==''?Math.min(Number(el.max),Math.max(Number(el.min),n)):aceptado;
                }
                const value=el.type==='range'||el.dataset.numero?Number(el.value):el.value;
                el.disabled=true;
                try{await store(key,value);aceptado=el.value;}
                catch(e){
                    el.value=aceptado;toast(String(e),'❌');
                    if(el.dataset.numero)el.dispatchEvent(new Event('input'));
                    if(percent){fillRange(el);percent.textContent=formats[el.dataset.format](Number(el.value));}
                }finally{el.disabled=false;}
            });
        });
        c.querySelectorAll('[data-choice]').forEach(el=>el.addEventListener('click',()=>{
            const key=el.dataset.choice,options=JSON.parse(el.dataset.options),row=el.closest('.detail-item');
            popoverSelect(row,{
                title:row.querySelector('.dt').textContent,
                options:options.map(([val,name])=>({val,label:esc(name)})),
                current:el.dataset.value,
                onSelect:async val=>{
                    const [id,name]=options.find(([id])=>String(id)===val);
                    el.disabled=true;
                    try{await store(key,id);el.dataset.value=id;el.title=name;el.querySelector('span').textContent=name;}
                    catch(e){toast(String(e),'❌');}
                    finally{el.disabled=false;}
                },
            });
        }));
        c.querySelectorAll('[data-toggle]').forEach(el=>{
            const key=el.dataset.toggle;
            setupToggle(key,async active=>{await save({[key]:active},restart);});
        });
    }catch(e){c.innerHTML=renderHeader(title)+renderInfoItem('No se pudo leer la configuración de BookOS',esc(String(e)));}
}
// Los valores de bookos-shell/src/tema.rs (claro, oscuro): el círculo tiene
// que ser el color que va a salir en el panel, no uno parecido.
const ACENTOS=[['azul','Azul','#007aff','#5c95ff'],['indigo','Índigo','#5856d6','#7d7aff'],['morado','Morado','#af52de','#c979f0'],
    ['rosa','Rosa','#ff2d55','#ff6482'],['rojo','Rojo','#ff3b30','#ff4a4a'],['naranja','Naranja','#ff9500','#f8a13a'],
    ['amarillo','Amarillo','#ffcc00','#f8db36'],['arena','Arena','#ffeec0','#ffeec0'],['verde','Verde','#34c759','#65ff8c'],
    ['turquesa','Turquesa','#009ba8','#40cbd4'],['grafito','Grafito','#6e6e73','#a1a1a6']];
const colorAcento=(n,oscuro)=>{const a=ACENTOS.find(x=>x[0]===n)||ACENTOS[0];return oscuro?a[3]:a[2];};
// El color del icono tintado según el deslizador de intensidad: a la
// izquierda saturado y hondo, a la derecha lavado hacia blanco.
export const tinte=(h,s)=>`hsl(${h},${Math.round(90-(s/100)*55)}%,${Math.round(42+(s/100)*38)}%)`;
const ventana=`<span class="ap-ventana"><span class="ap-puntos"><i></i><i></i><i></i></span><span class="ap-linea"></span><span class="ap-linea corta"></span></span>`;
const opcion=(grupo,valor,nombre,actual,mini)=>`<button type="button" class="ap-opcion" role="radio" aria-checked="${valor===actual}" data-${grupo}="${valor}">${mini}<span class="ap-nombre">${esc(_tr(nombre))}${grupo==='iconos'?'<svg class="ap-seleccion" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8 3 3 7-7"/></svg>':''}</span></button>`;
const marcar=(c,grupo,valor)=>c.querySelectorAll(`[data-${grupo}]`).forEach(b=>b.setAttribute('aria-checked',String(b.dataset[grupo]===String(valor))));
async function guardar(d,clave,valor){
    await save({[clave]:valor});d[clave]=valor;
    // El compositor aplica la recarga de forma asíncrona.
    if(clave.startsWith('tema'))setTimeout(()=>window.refrescarTema?.(),300);
}
// Miniaturas que funcionan como radio. Se marca antes de guardar para que el
// clic responda al instante; si el compositor lo rechaza se vuelve a lo que
// había. El data-* es texto: si la clave es booleana se guarda como booleano.
function elegir(c,d,grupo,clave,alCambiar){
    c.querySelectorAll(`[data-${grupo}]`).forEach(b=>b.addEventListener('click',async()=>{
        const antes=d[clave],valor=typeof antes==='boolean'?b.dataset[grupo]==='true':b.dataset[grupo];
        if(valor===antes)return;
        marcar(c,grupo,valor);alCambiar?.(valor);
        try{await guardar(d,clave,valor);}
        catch(e){marcar(c,grupo,antes);alCambiar?.(antes);toast(String(e),'❌');}
    }));
}
const terminal=`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>`;
export async function appearance(c,icons){
    c.innerHTML=renderHeader('Apariencia')+renderSkeleton(3);
    let d;
    try{d=await config();}
    catch(e){c.innerHTML=renderHeader('Apariencia')+renderInfoItem('No se pudo leer la configuración de BookOS',esc(String(e)));return;}
    const [fondo,iconos,paleta]=await Promise.all([
        fondoMiniatura(),
        tauriInvoke('get_icon_style').then(r=>JSON.parse(r).mode).catch(()=>''),
        getSetting('ColorPalette','false'),
    ]);
    const oscuro=d.tema_efectivo==='oscuro';
    const color=n=>colorAcento(n,oscuro);
    const nombreAcento=n=>_tr((ACENTOS.find(x=>x[0]===n)||[,n])[1]);
    // Cada variante del tintado guarda su tono; la ficha enseña la del tema puesto.
    const variante=oscuro?'dark':'light',ls=(k,def)=>parseInt(localStorage.getItem(`bookos_tint_${variante}_${k}`)||def,10);
    const tono=ls('hue',210),fuerza=ls('strength',oscuro?70:45);
    const icono=(fondoFicha,glifo,trazo)=>`<span class="ap-icono" style="background:${fondoFicha}"><span class="ap-glifo" style="background:${glifo};color:${trazo}">${terminal}</span></span>`;
    const segMaterial=[['opaco','Opaco'],['cristal','Cristal']].map(([v,t])=>`<button type="button" class="bk-seg-btn${v===d.superficies?' active':''}" data-material="${v}" aria-pressed="${v===d.superficies}">${esc(_tr(t))}</button>`).join('');
    const cristalDisponible=()=>d.efectos!=='reducidos'&&!d.alto_contraste&&!d.bajo_consumo;
    const vistaOscura=modo=>{
        if(modo==='claro'||modo==='oscuro')return modo==='oscuro';
        const minutos=hora=>{
            const [h,m]=String(hora??'').split(':').map(Number);
            return h*60+m;
        };
        const desde=minutos(d.tema_claro_desde),hasta=minutos(d.tema_oscuro_desde);
        if(!Number.isFinite(desde)||!Number.isFinite(hasta))return oscuro;
        const ahora=new Date(),min=ahora.getHours()*60+ahora.getMinutes();
        return desde===hasta||!(desde<hasta?min>=desde&&min<hasta:min>=desde||min<hasta);
    };
    const cristalActivo=()=>d.superficies==='cristal'&&cristalDisponible();
    const puedeAjustar=Number.isInteger(d.cristal_transparencia);
    const nivelInicial=puedeAjustar?d.cristal_transparencia:50;
    const horas=`<div class="ap-horas"${d.tema==='automatico'?'':' hidden'}>
        ${renderRowItem('Tema claro desde','',`<input class="bk-time" data-config="tema_claro_desde" type="time" value="${esc(d.tema_claro_desde)}">`)}
        ${renderRowItem('Tema oscuro desde','',`<input class="bk-time" data-config="tema_oscuro_desde" type="time" value="${esc(d.tema_oscuro_desde)}">`)}
    </div>`;
    c.innerHTML=renderHeader('Apariencia')+`<div class="ap" style="--ap-acento:${color(d.acento)}${fondo?`;--ap-fondo:url('${esc(fondo)}')`:''}">
        <div class="theme-block">
            <div class="ap-cab"><span class="dt">${_tr('Tema')}</span></div>
            <div class="ap-opciones" role="radiogroup" aria-label="${esc(_tr('Tema'))}">
                ${opcion('tema','claro','Claro',d.tema,`<span class="ap-mini claro">${ventana}</span>`)}
                ${opcion('tema','oscuro','Oscuro',d.tema,`<span class="ap-mini oscuro">${ventana}</span>`)}
                ${opcion('tema','automatico','Automático',d.tema,`<span class="ap-mini auto"><span class="ap-capa claro">${ventana}</span><span class="ap-capa oscuro">${ventana}</span></span>`)}
            </div>
            ${horas}
            ${d.superficies!==undefined?`
                <div class="theme-block-divider"></div>
                ${renderRowItem('Material del sistema','',`<div class="bk-seg" role="group" aria-label="${esc(_tr('Material del sistema'))}">${segMaterial}</div>`)}
                <div class="vista-mat ap-material-vista ${vistaOscura(d.tema)?'oscuro':'claro'} ${cristalActivo()?'cristal':'solido'}" style="${estiloMaterial(nivelInicial)}" data-vista-material aria-hidden="true">
                    <div class="mat ap-material-barra">
                        <span class="ap-material-escritorio"><b></b><b></b>${esc(d.nombres_escritorios?.[0]||_tr('Escritorio'))}</span>
                        <span class="ap-material-estado">${ICONO_WIDGET.red}${ICONO_WIDGET.control}</span>
                    </div>
                    <div class="mat ap-material-aviso"><strong>${esc(_tr('Notificaciones'))}</strong><span>${esc(_tr('Este es un aviso de prueba de Ajustes.'))}</span></div>
                    <div class="mat dock-bar">
                        ${['launchpad','bookos-explorer','bookos-player','bookos-settings'].map(icono=>`<i class="con-icono"><img src="./assets/apps/${icono}.svg" alt=""></i>`).join('')}
                    </div>
                </div>
                <div class="ap-material-control bk-slider-row">
                    <div class="detail-texts">
                        <label for="ap-cristal-transparencia" class="dt">${esc(_tr('Transparencia del cristal'))}</label>
                        <output id="ap-valor-transparencia" for="ap-cristal-transparencia" class="ds">${nivelInicial} %</output>
                    </div>
                    <input id="ap-cristal-transparencia" type="range" class="bk-range" min="0" max="100" step="1" value="${nivelInicial}"${puedeAjustar&&cristalActivo()?'':' disabled'}>
                    <div class="ap-material-extremos" aria-hidden="true"><span>${esc(_tr('Más opaco'))}</span><span>${esc(_tr('Más translúcido'))}</span></div>
                </div>
                ${!puedeAjustar?`<p class="ds ap-nota">${esc(_tr('La sesión de BookOS debe actualizarse para ajustar la transparencia.'))}</p>`:''}
                ${!cristalDisponible()?`<p class="ds ap-nota">${esc(_tr('El material se muestra opaco con efectos reducidos, alto contraste o bajo consumo.'))}</p>`:''}
            `:''}
        </div>
        ${renderSection('Color e iconos')}
        <div class="theme-block">
            <div class="ap-cab"><span class="dt">${_tr('Color de acento')}</span><span class="ap-valor" id="ap-acento-nombre">${esc(nombreAcento(d.acento))}</span></div>
            ${paleta==='true'?`<span class="ds ap-nota">${_tr('Ahora sigue al fondo de pantalla: el color que elijas durará hasta el próximo cambio de fondo.')}</span>`:''}
            <div class="ap-colores" role="radiogroup" aria-label="${esc(_tr('Color de acento'))}">
                ${ACENTOS.map(([id,nombre])=>`<button type="button" class="ap-color" role="radio" aria-checked="${id===d.acento}" data-acento="${id}" title="${esc(_tr(nombre))}" aria-label="${esc(_tr(nombre))}" style="--c:${color(id)}"></button>`).join('')}
            </div>
            <div class="theme-block-divider"></div>
            <div class="ap-cab"><span class="dt">${_tr('Estilo de iconos')}</span></div>
            <div class="ap-opciones iconos" role="radiogroup" aria-label="${esc(_tr('Estilo de iconos'))}">
                ${opcion('iconos','light','Claro',iconos,icono('#fff','#f2f2f7','#1c1c1e'))}
                ${opcion('iconos','dark','Oscuro',iconos,icono('#1c1c2e','#2c2c34','#fff'))}
                ${opcion('iconos','tinted','Tintado',iconos,icono(oscuro?'#1c1c2e':'#fff',tinte(tono,fuerza),'#fff'))}
            </div>
            <div id="ap-tint-options"${iconos==='tinted'?'':' hidden'}>${renderNavRow('Personalizar el tintado','Tono e intensidad de los iconos',{id:'native-icons'})}</div>
        </div>
    </div>`;

    const vistaMaterial=c.querySelector('[data-vista-material]');
    const transparencia=c.querySelector('#ap-cristal-transparencia');
    const valorTransparencia=c.querySelector('#ap-valor-transparencia');
    let guardandoTransparencia=false;
    const pintarTransparencia=nivel=>{
        for(const [clave,valor] of Object.entries(opacidadesMaterial(nivel)))vistaMaterial.style.setProperty(clave,valor);
        if(!transparencia)return;
        fillRange(transparencia);
        valorTransparencia.value=`${nivel} %`;
    };
    const actualizarMaterial=modo=>{
        if(!vistaMaterial)return;
        const oscuro=vistaOscura(modo),cristal=cristalActivo();
        vistaMaterial.classList.toggle('oscuro',oscuro);
        vistaMaterial.classList.toggle('claro',!oscuro);
        vistaMaterial.classList.toggle('cristal',cristal);
        vistaMaterial.classList.toggle('solido',!cristal);
        if(transparencia)transparencia.disabled=!puedeAjustar||guardandoTransparencia||!cristal;
        pintarTransparencia(Number(transparencia?.value??50));
    };
    elegir(c,d,'tema','tema',v=>{
        c.querySelector('.ap-horas').hidden=v!=='automatico';
        actualizarMaterial(v);
    });
    const botonesMaterial=c.querySelectorAll('[data-material]');
    botonesMaterial.forEach(btn=>btn.addEventListener('click',async()=>{
        const v=btn.dataset.material;
        if(v===d.superficies)return;
        botonesMaterial.forEach(b=>{b.disabled=true;});
        try{
            await save({superficies:v});
            d.superficies=v;
            botonesMaterial.forEach(b=>{
                const on=b===btn;
                b.classList.toggle('active',on);
                b.setAttribute('aria-pressed',String(on));
            });
            actualizarMaterial(d.tema);
        }catch(err){toast(String(err),'❌');}
        finally{botonesMaterial.forEach(b=>{b.disabled=false;});}
    }));
    actualizarMaterial(d.tema);
    transparencia?.addEventListener('input',()=>pintarTransparencia(Number(transparencia.value)));
    transparencia?.addEventListener('change',async()=>{
        const valor=Number(transparencia.value);
        if(valor===d.cristal_transparencia)return;
        guardandoTransparencia=true;
        transparencia.disabled=true;
        try{await guardar(d,'cristal_transparencia',valor);}
        catch(err){
            transparencia.value=d.cristal_transparencia;
            pintarTransparencia(d.cristal_transparencia);
            toast(String(err),'❌');
        }finally{
            guardandoTransparencia=false;
            transparencia.disabled=!cristalActivo();
        }
    });
    elegir(c,d,'acento','acento',v=>{
        c.querySelector('.ap').style.setProperty('--ap-acento',color(v));
        c.querySelector('#ap-acento-nombre').textContent=nombreAcento(v);
    });
    c.querySelectorAll('.bk-time').forEach(el=>el.addEventListener('change',async()=>{
        const clave=el.dataset.config;
        try{await guardar(d,clave,el.value);actualizarMaterial(d.tema);}
        catch(e){el.value=d[clave];toast(String(e),'❌');}
    }));
    let iconoActual=iconos;
    const opcionesTinte=c.querySelector('#ap-tint-options');
    const botonesIconos=c.querySelectorAll('[data-iconos]');
    c.querySelectorAll('[data-iconos]').forEach(b=>b.addEventListener('click',async()=>{
        const modo=b.dataset.iconos,antes=iconoActual;
        if(modo===antes)return;
        marcar(c,'iconos',modo);iconoActual=modo;
        opcionesTinte.hidden=true;
        botonesIconos.forEach(b=>{b.disabled=true;});
        toast(_tr('Aplicando iconos…'),'🔄');
        // El tintado reescribe ~8k SVG: tarda unos segundos y se hace con los
        // ajustes que dejó la subpágina para el tema que esté puesto.
        const extra=modo==='tinted'?{hue:tono,strength:fuerza,dark:oscuro,
            tintBase:localStorage.getItem('bookos_tint_base')!=='0',tintLogo:false,logoHue:tono}:{};
        try{
            const r=JSON.parse(await tauriInvoke('set_icon_style',{mode:modo,...extra}));
            if(!r.ok)throw new Error(r.error||'');
            localStorage.setItem('bookos_icon_style',modo);
            toast(_tr('Iconos aplicados'),'✅');
        }catch(e){marcar(c,'iconos',antes);iconoActual=antes;toast(_tr('No se pudieron aplicar los iconos')+(e.message?': '+e.message:''),'❌');}
        finally{
            opcionesTinte.hidden=iconoActual!=='tinted';
            botonesIconos.forEach(b=>{b.disabled=false;});
        }
    }));
    c.querySelector('#native-icons').addEventListener('click',()=>{window.pushSubNav?.(()=>appearance(c,icons));icons?.();});
}
// De cálida a fría, como se lee la luz. La pista lleva los colores de verdad
// del tinte —los multiplicadores que aplica el compositor a 2500, 6500 y
// 8000 K—, así que se ve hacia dónde va antes de soltar.
function tonalidad(value){
    const fila=range('luz_nocturna_temperatura','Tonalidad',value,2500,8000,100,'k').replace('class="bk-range"','class="bk-range bk-temp"');
    const ejes=`<div class="bk-temp-ejes" aria-hidden="true"><span>${esc(_tr('Cálida'))}</span><span>${esc(_tr('Fría'))}</span></div>`;
    return fila.slice(0,-'</div>'.length)+ejes+'</div>';
}
// La luz nocturna. Los límites son los que valida bookos-comp (ajustes.rs).
export async function nightLight(c,{disponible=true}={}){
    await page(c,'Luz nocturna',d=>[
        ['',[
            select('luz_nocturna','Luz nocturna',d.luz_nocturna,[['no','Apagada'],['si','Encendida'],['programada','Programada']],
                d.luz_nocturna==='programada'&&typeof d.luz_nocturna_activa==='boolean'?(d.luz_nocturna_activa?'Activa ahora':'Inactiva ahora'):''),
            tonalidad(d.luz_nocturna_temperatura),
        ]],
        ['Horario',[
            renderRowItem('Desde','Con el modo programado',`<input class="bk-time" data-config="luz_nocturna_desde" type="time" value="${esc(d.luz_nocturna_desde)}">`),
            renderRowItem('Hasta','',`<input class="bk-time" data-config="luz_nocturna_hasta" type="time" value="${esc(d.luz_nocturna_hasta)}">`),
        ]],
        ...(disponible?[]:[['',[renderInfoItem('Esta sesión no puede teñir la pantalla','Solo funciona en una sesión de BookOS iniciada desde la pantalla de acceso. Lo que elijas se guarda igualmente.')]]]),
    ]);
}

export async function screensaver(c){
    c.innerHTML = renderHeader('Salvapantallas') + renderSkeleton(2);
    let d;
    try {
        d = await config();
    } catch(e) {
        c.innerHTML = renderHeader('Salvapantallas') + renderInfoItem('No se pudo leer la configuración de BookOS', esc(String(e)));
        return;
    }
    if(d.salvapantallas_estilo === undefined) d.salvapantallas_estilo = 'estela';
    if(d.salvapantallas_inactividad === undefined) d.salvapantallas_inactividad = 1200;

    const nombreEstilo = v => v === 'rebote' ? _tr('DVD') : _tr('Ondas');
    const inact = d.salvapantallas_inactividad ?? 1200;
    const activo = inact > 0;
    const duraciones = [60, 120, 300, 600, 900, 1200, 1800, 3600];

    const mini = estilo => `<span class="ap-mini sp-mini" data-sp-mini="${estilo}" aria-hidden="true"><span class="ds">${_tr('Cargando…')}</span></span>`;

    c.innerHTML = renderHeader('Salvapantallas') + `<div class="theme-block">
        <div class="ap-cab">
            <span class="dt">${_tr('Estilo')}</span>
            <span class="ap-valor" id="sp-estilo-nombre">${esc(nombreEstilo(d.salvapantallas_estilo))}</span>
        </div>
        <div class="ap-opciones" role="radiogroup" aria-label="${esc(_tr('Estilo de salvapantallas'))}">
            ${opcion('salva-estilo', 'estela', 'Ondas', d.salvapantallas_estilo, mini('estela'))}
            ${opcion('salva-estilo', 'rebote', 'DVD', d.salvapantallas_estilo, mini('rebote'))}
        </div>
    </div>
    ${renderSection('Inactividad')}
    ${renderCard([
        renderRowItem('Activar salvapantallas', 'Mostrar animaciones sobre fondo negro al estar inactivo', renderToggle('sp-toggle', activo)),
        `<div id="sp-tiempo-row"${activo ? '' : ' style="display:none"'}>${duration('salvapantallas_inactividad', 'Iniciar tras', inact || 1200, duraciones)}</div>`,
        renderNavRow('Vista previa', 'Mueve el ratón o pulsa una tecla para salir de la vista previa', { id: 'sp-probar', right: `<span class="disp-valor" style="color:var(--blue);font-weight:600">${_tr('Probar')}${chevron()}</span>` })
    ])}
    ${renderCard([
        renderInfoItem('Atajo de teclado', 'Puedes iniciar o quitar el salvapantallas en cualquier momento pulsando Super + Alt + S.')
    ])}`;

    elegir(c, d, 'salva-estilo', 'salvapantallas_estilo', v => {
        const nom = c.querySelector('#sp-estilo-nombre');
        if(nom) nom.textContent = nombreEstilo(v);
    });

    // El SVG viene del compositor para que una mejora de las ondas no deje
    // otra animación distinta en Ajustes. Al navegar se descarta la respuesta.
    c.querySelectorAll('[data-sp-mini]').forEach(async mini => {
        try {
            const svg = await tauriInvoke('bookos_get_screensaver_preview', {estilo: mini.dataset.spMini});
            if(!mini.isConnected) return;
            const img = document.createElement('img');
            img.alt = '';
            img.onload = () => { if(mini.isConnected) mini.replaceChildren(img); };
            img.onerror = () => { if(mini.isConnected) mini.textContent = _tr('Vista previa no disponible'); };
            img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        } catch(e) {
            if(mini.isConnected){
                mini.textContent = _tr('Vista previa no disponible');
                mini.title = String(e);
            }
        }
    });

    setupToggle('sp-toggle', async active => {
        const anterior = d.salvapantallas_inactividad;
        const nuevo = active ? d._ultimoInact || 1200 : 0;
        const row = c.querySelector('#sp-tiempo-row');
        await guardar(d, 'salvapantallas_inactividad', nuevo);
        if(anterior > 0) d._ultimoInact = anterior;
        if(!row.isConnected) return;
        row.style.display = active ? '' : 'none';
        if(active){
            const btn = row.querySelector('.bk-select');
            const nom = nuevo < 60 ? `${nuevo} s` : nuevo % 3600 === 0 ? `${nuevo / 3600} h` : `${Math.round(nuevo / 60)} min`;
            btn.dataset.value = String(nuevo);
            btn.title = nom;
            btn.querySelector('span').textContent = nom;
        }
    });

    c.querySelectorAll('[data-choice]').forEach(el => el.addEventListener('click', () => {
        const key = el.dataset.choice, options = JSON.parse(el.dataset.options), row = el.closest('.detail-item');
        popoverSelect(row, {
            title: row.querySelector('.dt').textContent,
            options: options.map(([val, name]) => ({ val, label: esc(name) })),
            current: el.dataset.value,
            onSelect: async val => {
                const opt = options.find(([id]) => String(id) === val);
                const id = Number(val);
                const name = opt ? opt[1] : String(val);
                el.disabled = true;
                try {
                    await guardar(d, key, id);
                    el.dataset.value = String(id);
                    el.title = name;
                    el.querySelector('span').textContent = name;
                } catch(e) {
                    toast(String(e), '❌');
                } finally {
                    el.disabled = false;
                }
            },
        });
    }));

    const probar = c.querySelector('#sp-probar');
    probar.addEventListener('click', async () => {
        if(probar.getAttribute('aria-busy') === 'true') return;
        probar.setAttribute('aria-busy', 'true');
        try {
            await tauriInvoke('bookos_preview_screensaver', {estilo: d.salvapantallas_estilo});
        } catch(e) {
            toast(String(e), '❌');
        } finally {
            probar.removeAttribute('aria-busy');
        }
    });
}

// ── Pantalla de bloqueo ────────────────────────────────────────────────────
// La de bookos-desktop, la que pinta bookos-shell (bloqueo.rs) con las claves
// `bloqueo_*`. El editor de SDDM ya no cuelga de aquí: aquel tema QML era el
// bloqueo de la sesión Plasma y nada de lo que ajustaba se ve con Win+L.

// Medidas en píxeles lógicos de bloqueo.rs. La maqueta las pasa a `cqh` con el
// alto lógico de la pantalla, así guarda la proporción real a cualquier tamaño.
const LK={fecha:22,nombre:20,campoAncho:312,campoAlto:44,mediosAncho:372,mediosAlto:204,mediosArte:96,energia:32,margenEnergia:22,
    // Lo que mide el bloque de acceso bajo el avatar; con ello calcula bloqueo.rs
    // el piso de la tarjeta multimedia (`medios_y_asentada`).
    bajoAvatar:12+24+16+44+10+20+16+24};
// Los valores por defecto y los límites, de config.rs y ajustes.rs. Fuera de los
// límites el compositor rechaza la configuración entera.
const LK_DEF={bloqueo_avatar_x:.5,bloqueo_nombre_x:.5,bloqueo_campo_x:.5,bloqueo_medios_x:.05,bloqueo_avatar_dy:0,bloqueo_nombre_dy:0,bloqueo_campo_dy:0,bloqueo_reloj_x:.05,bloqueo_reloj_y:.08,bloqueo_acceso_y:.7,bloqueo_medios_y:.38,bloqueo_reloj_tamano:144,bloqueo_avatar_tamano:64,bloqueo_reloj_fuente:'moderna',bloqueo_reloj_grosor:400,bloqueo_reloj_formato:'24h',bloqueo_reloj_diseno:'linea',bloqueo_reloj_color:'blanco'};
// Los estilos de reloj de config.rs (`FuenteReloj`). Cuáles se pueden elegir lo
// dice el compositor en `bloqueo_reloj_fuentes`: solo los que tienen la fuente
// instalada, mirado en la misma base de fuentes con la que dibuja el bloqueo.
const LK_ESTILOS={moderna:'Moderna',neutra:'Neutra',redondeada:'Redondeada',clasica:'Clásica',display:'Display',mono:'Mono',elegante:'Editorial',geometrica:'Geométrica',humanista:'Humanista',terminal:'Terminal',estrecha:'Estrecha',tecnica:'Técnica'};
const lkFamilia=(d,nombre=d.bloqueo_reloj_fuente)=>(d.bloqueo_reloj_fuentes||[]).find(f=>f.nombre===nombre)?.familia||'';
// La fecha va en Medium, como en bloqueo.rs: no sigue al grosor de la hora.
const lkLetra=(d,peso)=>{const f=lkFamilia(d);return `${f?`font-family:'${f}';`:''}font-weight:${peso}`;};
const LK_LIM={bloqueo_avatar_x:[0,1],bloqueo_nombre_x:[0,1],bloqueo_campo_x:[0,1],bloqueo_medios_x:[0,1],bloqueo_avatar_dy:[-.8,.8],bloqueo_nombre_dy:[-.8,.8],bloqueo_campo_dy:[-.8,.8],bloqueo_reloj_x:[0,1],bloqueo_reloj_y:[.02,.4],bloqueo_acceso_y:[.18,.72],bloqueo_medios_y:[.1,.88],bloqueo_reloj_tamano:[72,220],bloqueo_avatar_tamano:[64,220]};
const lkLimitar=(k,v)=>Math.min(LK_LIM[k][1],Math.max(LK_LIM[k][0],v));
// Como bloqueo.rs desde la 0.2.4: el bloque del reloj se alinea hacia el lado al que se lleva.
const lkAlinear=d=>(d.bloqueo_reloj_x??.5)<.34?'left':(d.bloqueo_reloj_x??.5)>.66?'right':'center';
// Estilos completos del reloj: fijan fuente, tamaño, grosor y diseño a la vez.
// Apilado va a 144 porque bloqueo.rs lo escala a 0,72 (104 por renglón).
const LK_PRESETS=[
    ['sobrio','Sobrio',{bloqueo_reloj_fuente:'moderna',bloqueo_reloj_tamano:104,bloqueo_reloj_grosor:600,bloqueo_reloj_diseno:'linea'}],
    ['amplio','Amplio',{bloqueo_reloj_fuente:'moderna',bloqueo_reloj_tamano:148,bloqueo_reloj_grosor:500,bloqueo_reloj_diseno:'linea'}],
    ['editorial','Editorial',{bloqueo_reloj_fuente:'clasica',bloqueo_reloj_tamano:118,bloqueo_reloj_grosor:500,bloqueo_reloj_diseno:'linea'}],
    ['apilado','Apilado',{bloqueo_reloj_fuente:'moderna',bloqueo_reloj_tamano:144,bloqueo_reloj_grosor:600,bloqueo_reloj_diseno:'apilado'}],
    ['mono','Mono',{bloqueo_reloj_fuente:'mono',bloqueo_reloj_tamano:96,bloqueo_reloj_grosor:500,bloqueo_reloj_diseno:'linea'}],
];
const lkEscala=d=>({linea:1,apilado:.72,texto:.32,digital:1,compacto:.72}[d.bloqueo_reloj_diseno]??1);
const lkAltoReloj=d=>d.bloqueo_reloj_tamano*1.3*((['apilado','texto'].includes(d.bloqueo_reloj_diseno)?2:1)*lkEscala(d)+(d.bloqueo_reloj_formato==='12h'?.18:0))+(d.bloqueo_fecha!==false?LK.fecha*1.3:0);
function lkNumero(n,es){
    const cortos=es?['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve']:['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
    if(cortos[n])return cortos[n];
    const decenas=es?['','','veinte','treinta','cuarenta','cincuenta']:['','','twenty','thirty','forty','fifty'];
    return decenas[Math.floor(n/10)]+(n%10?(es?' y ':'-')+cortos[n%10]:'');
}
function lkHora(d,hoy){
    const h=hoy.getHours(),m=hoy.getMinutes(),doce=d.bloqueo_reloj_formato==='12h',horas=doce?(h%12||12):h;
    const es=getLang().startsWith('es'),dos=n=>String(n).padStart(2,'0');
    let lineas;
    if(d.bloqueo_reloj_diseno==='apilado')lineas=[dos(horas),dos(m)];
    else if(d.bloqueo_reloj_diseno==='digital')lineas=[`${dos(horas)} · ${dos(m)}`];
    else if(d.bloqueo_reloj_diseno==='compacto')lineas=[`${horas}:${dos(m)}`];
    else if(d.bloqueo_reloj_diseno==='texto')lineas=[es&&horas===1?'una':lkNumero(horas,es),es?(m?'y '+lkNumero(m,true):'en punto'):(m?lkNumero(m,false):'o’clock')];
    else lineas=[`${doce?horas:dos(horas)}:${dos(m)}`];
    return {lineas,periodo:doce?(h<12?'AM':'PM'):''};
}
/// Cuántos píxeles lógicos se mete el reloj en el bloque de acceso (0 si no).
/// bloqueo.rs no lo impide —solo pone un piso a la música—, así que lo frena el
/// editor. Las líneas miden 1,3 veces la letra, el alto de línea de iced.
function lkSolape(d,alto){
    const finReloj=d.bloqueo_reloj_y*alto+lkAltoReloj(d);
    return Math.max(0,finReloj+8-d.bloqueo_acceso_y*alto);
}
/// El valor más cercano a `v` que no empeora el solape: si ya venía solapado de
/// antes, deja mover en la dirección que lo arregla. Por bisección y no
/// rechazando: un arrastre rápido salta muchos píxeles por evento, y rechazarlo
/// entero dejaba la pieza lejos del tope en vez de pegada a él.
function lkAjustar(d,clave,v,alto){
    if(clave==='bloqueo_medios_y'){
        // Como bloqueo.rs desde la 0.2.4: solo hay piso si la música comparte
        // columna con el acceso (medido en un ancho de 1280).
        const m0=(1280-LK.mediosAncho)*d.bloqueo_medios_x,a0=(1280-LK.campoAncho)*d.bloqueo_avatar_x;
        const junto=m0<a0+LK.campoAncho&&a0<m0+LK.mediosAncho;
        const piso=junto?(d.bloqueo_acceso_y*alto+d.bloqueo_avatar_tamano+LK.bajoAvatar)/alto:.1;
        return Math.max(piso,Math.min(v,(alto-LK.mediosAlto-40)/alto));
    }
    if(clave.endsWith('_dy')){
        const avatar=clave==='bloqueo_avatar_dy',nombre=clave==='bloqueo_nombre_dy';
        const base=d.bloqueo_acceso_y*alto+(avatar?0:d.bloqueo_avatar_tamano+(nombre?12:(d.bloqueo_nombre!==false?36:0)+16));
        const tam=avatar?d.bloqueo_avatar_tamano+LK.bajoAvatar:(nombre?26:LK.campoAlto+90);
        return Math.max(-base/alto,Math.min(v,(alto-base-tam)/alto));
    }
    if(clave.endsWith('_x'))return v;
    const vale=x=>lkSolape({...d,[clave]:x},alto)<=lkSolape(d,alto);
    if(vale(v))return v;
    let bien=d[clave],mal=v;
    for(let i=0;i<14;i++){const m=(bien+mal)/2;if(vale(m))bien=m;else mal=m;}
    // Se redondea hacia el lado bueno, el de `bien`, para no meterse ni medio píxel.
    const r=bien>mal?Math.ceil:Math.floor;
    return LK_LIM[clave][1]>1?r(bien):r(bien*1000)/1000;
}
// Las piezas que se pueden tocar: qué clave mueven, cuál las redimensiona y
// cuál las enseña u oculta.
const LK_PIEZAS={
    reloj:{nombre:'Reloj',x:'bloqueo_reloj_x',y:'bloqueo_reloj_y',tam:'bloqueo_reloj_tamano',ver:[['bloqueo_fecha','Fecha']]},
    acceso:{nombre:'Usuario y acceso',x:'bloqueo_avatar_x',y:'bloqueo_avatar_dy',tam:'bloqueo_avatar_tamano',ver:[['bloqueo_nombre','Nombre de usuario']]},
    medios:{nombre:'Controles multimedia',x:'bloqueo_medios_x',y:'bloqueo_medios_y',ver:[['bloqueo_medios','Mostrar']]},
    energia:{nombre:'Botón de apagado',ver:[['bloqueo_energia','Mostrar']],tip:'Apagar, reiniciar o suspender sin desbloquear'},
};

/// La pantalla de bloqueo dibujada en HTML con la configuración `d`. La misma
/// para la portada y para el editor: en el editor las piezas se pueden tocar y
/// las ocultas salen en fantasma para poder volver a encenderlas.
function lkMaqueta(d,{ancho,alto,fondo,usuario,bateria,editable=false,sel=''}){
    const q=px=>`${(px/alto*100).toFixed(3)}cqh`;
    const rgba=c=>`rgba(${c.slice(0,3).map(v=>Math.round(v*255)).join(',')},${c[3]})`;
    const colores=d.bloqueo_fondo_campo&&d.bloqueo_tinta_campo?`--lk-fondo:${rgba(d.bloqueo_fondo_campo)};--lk-tinta:${rgba(d.bloqueo_tinta_campo)};`:'';
    const ver=k=>d[k]!==false;
    // Todas las piezas marcan la selección con las esquinas; solo las que tienen
    // tamaño las usan además como asas (`data-asa`).
    const esquinas=tam=>['tl','tr','bl','br'].map(x=>`<i class="ed-c ed-c-${x}"${tam?` data-asa="${x}"`:''}></i>`).join('');
    const pieza=(id,html,estilo,visible=true)=>{
        if(!editable&&!visible)return '';
        const p=LK_PIEZAS[id];
        return `<div class="lk-pieza lk-${id}${editable?' ed-el':''}${sel===id?' ed-sel':''}${visible?'':' lk-oculta'}" data-pieza="${id}" style="${estilo}"${editable?` tabindex="0" role="button" aria-label="${esc(_tr(p.nombre))}"`:''}>${html}${editable?esquinas(p.tam):''}</div>`;
    };
    const ini=esc((usuario.nombre||'?').charAt(0).toUpperCase());
    const foto=usuario.foto?`<span class="lk-foto" style="width:${q(d.bloqueo_avatar_tamano)};height:${q(d.bloqueo_avatar_tamano)};background-image:url('${esc(usuario.foto)}')"></span>`
        :`<span class="lk-foto" style="width:${q(d.bloqueo_avatar_tamano)};height:${q(d.bloqueo_avatar_tamano)};font-size:${q(d.bloqueo_avatar_tamano*.34)}">${ini}</span>`;
    const hoy=new Date();
    const hora=lkHora(d,hoy);
    const fecha=hoy.toLocaleDateString(getLang(),{weekday:'long',day:'numeric',month:'long'});
    const m0=(1280-LK.mediosAncho)*d.bloqueo_medios_x,a0=(1280-LK.campoAncho)*d.bloqueo_avatar_x;
    const piso=m0<a0+LK.campoAncho&&a0<m0+LK.mediosAncho?d.bloqueo_acceso_y*alto+d.bloqueo_avatar_tamano+LK.bajoAvatar:0;
    const mediosY=Math.max(Math.min(d.bloqueo_medios_y*alto,alto-LK.mediosAlto-40),piso);
    return `<div class="ed-stage lk-stage${d.tema==='claro'?' lk-claro':''}${editable?' lk-editable':''}" style="aspect-ratio:${ancho}/${alto};${colores}">
        ${fondo?`<div class="ed-bg" style="background-image:url('${esc(fondo)}')"></div>`:''}<div class="lk-velo"></div>
        ${pieza('reloj',`${ver('bloqueo_fecha')?`<span class="lk-fecha" style="font-size:${q(LK.fecha)};${lkLetra(d,500)}">${esc(fecha)}</span>`:''}<span class="lk-hora" style="font-size:${q(d.bloqueo_reloj_tamano*lkEscala(d))};${lkLetra(d,d.bloqueo_reloj_grosor??400)}${d.bloqueo_reloj_color==='tono'?';color:var(--lk-tono)':''}">${hora.lineas.map(l=>`<span style="display:block">${esc(l)}</span>`).join('')}</span>${hora.periodo?`<span class="lk-periodo" style="font-size:${q(d.bloqueo_reloj_tamano*.18)}">${hora.periodo}</span>`:''}`,
            `text-align:${lkAlinear(d)};align-items:${{left:'flex-start',right:'flex-end',center:'center'}[lkAlinear(d)]};top:${d.bloqueo_reloj_y*100}cqh;left:${(d.bloqueo_reloj_x??.5)*100}%;transform:translateX(-${(d.bloqueo_reloj_x??.5)*100}%);width:max-content;max-width:100%;padding-inline:${q(8)};box-sizing:border-box`)}
        ${pieza('acceso',`${foto}${ver('bloqueo_nombre')?`<span class="lk-nombre" style="font-size:${q(LK.nombre)};margin-top:${q(12)}">${esc(usuario.nombre)}</span>`:''}<span class="lk-campo" style="width:${q(LK.campoAncho)};height:${q(LK.campoAlto)};margin-top:${q(16)};padding:0 ${q(8)} 0 ${q(18)};gap:${q(10)};font-size:${q(16)}"><svg viewBox="0 0 24 24" style="width:${q(14)};height:${q(14)}" fill="none"><path d="M7.8 11V7.2a4.2 4.2 0 0 1 8.4 0V11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></path><rect x="3.8" y="9.8" width="16.4" height="12" rx="4.2" fill="currentColor"></rect></svg><span style="opacity:.65">│</span><span class="lk-enviar" style="width:${q(36)};height:${q(36)};font-size:${q(24)}">→</span></span>`,`top:${(d.bloqueo_acceso_y+d.bloqueo_avatar_dy)*100}cqh;left:${d.bloqueo_avatar_x*100}%;transform:translateX(-${d.bloqueo_avatar_x*100}%);width:max-content`)}
        ${pieza('medios',`<span class="lk-media-cabecera" style="gap:${q(14)}"><span class="lk-arte" style="width:${q(LK.mediosArte)};height:${q(LK.mediosArte)};font-size:${q(40)}">♫</span><span class="lk-pista" style="font-size:${q(15)}"><b>${esc(_tr('Canción'))}</b><span>${esc(_tr('Artista'))}</span></span></span><span class="lk-media-progreso" style="margin-top:${q(12)};height:${q(16)}"><span></span></span><span class="lk-media-mandos" style="height:${q(40)};margin-top:${q(8)};font-size:${q(24)}">‹<b>▶</b>›</span>`,
            `left:${d.bloqueo_medios_x*100}%;transform:translateX(-${d.bloqueo_medios_x*100}%);top:${(mediosY/alto*100).toFixed(3)}cqh;width:${q(LK.mediosAncho)};height:${q(LK.mediosAlto)};padding:${q(16)}`,ver('bloqueo_medios'))}
        <span class="lk-estado" style="right:${q(LK.margenEnergia+LK.energia+16)};top:${q(LK.margenEnergia)};height:${q(LK.energia)};font-size:${q(13)};gap:${q(12)}"><span>▰ ${Number.isFinite(parseInt(bateria?.percentage))?parseInt(bateria.percentage)+' %':'—'}</span><svg viewBox="0 0 24 24" style="width:${q(20)};height:${q(20)}" fill="none"><circle cx="12" cy="18.6" r="2" fill="currentColor"/><path d="M7.9 14.6a5.8 5.8 0 0 1 8.2 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M4.6 11.3a10.5 10.5 0 0 1 14.8 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M1.4 8a15 15 0 0 1 21.2 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg></span>
        ${pieza('energia',`<span class="lk-boton" style="width:${q(LK.energia)};height:${q(LK.energia)}"><svg viewBox="0 0 24 24" width="45%" height="45%" fill="none"><g transform="translate(-1.224 -1.224) scale(1.102)"><path d="M12 3.500v8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 6.500a7.500 7.500 0 1 0 10 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg></span>`,
            `left:auto;transform:none;right:${q(LK.margenEnergia)};top:${q(LK.margenEnergia)}`,ver('bloqueo_energia'))}
    </div>`;
}

// La miniatura y no el original: el fondo puede ser de 8K.
const fondoMiniatura=()=>tauriInvoke('get_current_wallpaper').then(r=>JSON.parse(r).path)
    .then(p=>p?tauriInvoke('wallpaper_preview',{path:p,hero:true}):'')
    .then(u=>u?getAssetUrl(u):'').catch(()=>'');
/// Lo que la maqueta necesita además de la configuración: el alto lógico de la
/// pantalla, el fondo y quién es el usuario.
async function lkContexto(){
    const [outs,fondo,ui,bateria]=await Promise.all([
        tauriInvoke('bookos_get_outputs').then(JSON.parse).catch(()=>[]),
        fondoMiniatura(),
        tauriInvoke('get_user_info').then(JSON.parse).catch(()=>({})),
        tauriInvoke('get_battery_status').then(JSON.parse).catch(()=>null),
    ]);
    const o=outs.find(x=>x.principal&&x.activa)||outs.find(x=>x.activa);
    return {ancho:o?.logico_ancho||1440,alto:o?.logico_alto||900,fondo,bateria,usuario:{nombre:ui.display_name||ui.username||_tr('Usuario'),foto:ui.avatar_data||''}};
}

export async function lockscreen(c){
    const title='Pantalla de bloqueo';
    c.innerHTML=renderHeader(title)+renderSkeleton(2);
    let d,ctx;
    try{[d,ctx]=await Promise.all([config(),lkContexto()]);}
    catch(e){c.innerHTML=renderHeader(title)+renderInfoItem('No se pudo leer la configuración de BookOS',esc(String(e)));return;}
    c.innerHTML=renderHeader(title)
        +`<div class="detail-card lk-portada"><div class="lk-marco">${lkMaqueta(d,ctx)}</div>
            <button type="button" class="btn btn-secondary" id="lk-personalizar">${_tr('Personalizar')}</button></div>`
        +renderCard([
            toggle('bloqueo_huella','Desbloquear con huella',d.bloqueo_huella,'Requiere un lector compatible y una huella registrada. La contraseña sigue disponible.'),
            ...(d.atenuacion_inactividad!==undefined?[duration('atenuacion_inactividad','Atenuar pantalla tras inactividad',d.atenuacion_inactividad,[0,60,120,300,600,900,1800,3600])]:[]),
            duration('bloqueo_inactividad','Bloquear tras inactividad',d.bloqueo_inactividad,[0,60,120,300,600,900,1800,3600]),
            ...(d.apagado_inactividad!==undefined?[duration('apagado_inactividad','Apagar pantalla tras inactividad',d.apagado_inactividad,[0,60,120,300,600,900,1800,3600])]:[]),
            duration('suspension_inactividad','Suspender tras el bloqueo',d.suspension_inactividad,[0,60,300,600,1800,3600]),
        ])
        +renderCard([toggle('bloqueo_animaciones','Animaciones',d.bloqueo_animaciones,'Al bloquear y al desbloquear')]);
    const abrir=()=>{window.pushSubNav?.(()=>lockscreen(c));lockEditor(c,d,ctx);};
    c.querySelector('#lk-personalizar').addEventListener('click',abrir);
    c.querySelector('.lk-marco').addEventListener('click',abrir);
    c.querySelectorAll('[data-toggle]').forEach(el=>setupToggle(el.dataset.toggle,async v=>{await save({[el.dataset.toggle]:v});d[el.dataset.toggle]=v;}));
    c.querySelectorAll('[data-choice]').forEach(el=>el.addEventListener('click',()=>{
        const key=el.dataset.choice,options=JSON.parse(el.dataset.options),row=el.closest('.detail-item');
        popoverSelect(row,{
            title:row.querySelector('.dt').textContent,
            options:options.map(([val,name])=>({val,label:esc(name)})),
            current:el.dataset.value,
            onSelect:async val=>{
                const [id,name]=options.find(([id])=>String(id)===val);
                try{await save({[key]:id});d[key]=id;el.dataset.value=id;el.title=name;el.querySelector('span').textContent=name;}
                catch(e){toast(String(e),'❌');}
            },
        });
    }));
}

/// El editor: la pantalla de bloqueo en grande y se toca lo que se quiere
/// cambiar. El reloj se mueve en ambos ejes; las demás piezas suben o bajan y tirar de una esquina del reloj o
/// de la foto cambia su tamaño. Cada gesto se guarda al soltar, como el resto de
/// Ajustes; el compositor aplica la composición nueva sin reiniciar el bloqueo.
function lockEditor(c,d,ctx){
    let sel='';
    const pintar=()=>{
        c.innerHTML=renderHeader('Personalizar')
            +`<div class="lk-editor">${lkMaqueta(d,{...ctx,editable:true,sel})}</div>`
            +hoja();
        enlazar();
    };
    const hoja=()=>{
        const p=LK_PIEZAS[sel];
        if(!p)return renderCard([renderInfoItem('Toca el reloj, el usuario, la música o el botón de apagado','Arrastra el reloj en horizontal o vertical; el grupo de usuario y la música se mueven en ambos ejes. Las esquinas del reloj y de la foto cambian su tamaño.')]);
        const filas=[];
        // Como en macOS: la hora de muestra dibujada en cada estilo, y el
        // grosor debajo. Solo con un compositor que ya conoce las claves.
        if(sel==='reloj'&&d.bloqueo_reloj_color!==undefined){
            const presentes=new Set((d.bloqueo_reloj_fuentes||[]).map(f=>f.nombre));
            filas.push(`<div class="detail-item"><span class="dt">${esc(_tr('Estilo'))}</span><div class="lk-estilos" role="radiogroup" aria-label="${esc(_tr('Estilo'))}">${LK_PRESETS.filter(([,,v])=>presentes.has(v.bloqueo_reloj_fuente)).map(([id,n,v])=>{
                const on=Object.entries(v).every(([k,x])=>d[k]===x);
                const fam=lkFamilia(d,v.bloqueo_reloj_fuente);
                return `<button type="button" class="lk-estilo${on?' on':''}" role="radio" aria-checked="${on}" data-preset="${id}"><span class="lk-estilo-muestra" style="font-family:'${esc(fam)}';font-weight:${v.bloqueo_reloj_grosor}">${v.bloqueo_reloj_diseno==='apilado'?'12<br>22':'12'}</span><span class="lk-estilo-nombre">${esc(_tr(n))}</span></button>`;
            }).join('')}</div></div>`,
            `<div class="detail-item"><span class="dt">${esc(_tr('Color de la hora'))}</span><div class="lk-estilos lk-disenos" role="radiogroup" aria-label="${esc(_tr('Color de la hora'))}">${[['blanco','Blanco'],['tono','Tono']].map(([v,n])=>`<button type="button" class="lk-estilo${d.bloqueo_reloj_color===v?' on':''}" role="radio" aria-checked="${d.bloqueo_reloj_color===v}" data-reloj-clave="bloqueo_reloj_color" data-reloj-valor="${v}"><span class="lk-estilo-muestra" style="${v==='tono'?'color:var(--lk-tono)':''}">12</span><span class="lk-estilo-nombre">${esc(_tr(n))}</span></button>`).join('')}</div></div>`);
        }
        if(sel==='reloj'&&d.bloqueo_reloj_fuentes?.length){
            const grosor=d.bloqueo_reloj_grosor??400;
            filas.push(`<div class="detail-item"><div class="lk-estilos" role="radiogroup" aria-label="${esc(_tr('Estilo'))}">${d.bloqueo_reloj_fuentes.map(f=>{
                const on=f.nombre===d.bloqueo_reloj_fuente;
                return `<button type="button" class="lk-estilo${on?' on':''}" role="radio" aria-checked="${on}" data-estilo="${esc(f.nombre)}">
                    <span class="lk-estilo-muestra" style="font-family:'${esc(f.familia)}';font-weight:${grosor}">12</span>
                    <span class="lk-estilo-nombre">${esc(_tr(LK_ESTILOS[f.nombre]||f.nombre))}</span></button>`;
            }).join('')}</div></div>`,
            `<div class="detail-item detail-item-row disp-brillo">
                <span class="dt">${_tr('Grosor')}</span>
                <div class="disp-brillo-ctl"><span class="lk-grosor-a" style="font-weight:100">A</span><input class="bk-range" type="range" id="lk-grosor" min="100" max="900" step="100" value="${grosor}" aria-label="${esc(_tr('Grosor'))}"><span class="lk-grosor-a" style="font-weight:900">A</span></div>
            </div>`);
        }
        if(sel==='reloj'&&d.bloqueo_reloj_diseno!==undefined){
            const opciones=(clave,titulo,lista)=>`<div class="detail-item"><span class="dt">${esc(_tr(titulo))}</span><div class="lk-estilos lk-disenos" role="radiogroup" aria-label="${esc(_tr(titulo))}">${lista.map(([v,n,muestra])=>`<button type="button" class="lk-estilo${d[clave]===v?' on':''}" role="radio" aria-checked="${d[clave]===v}" data-reloj-clave="${clave}" data-reloj-valor="${v}"><span class="lk-estilo-muestra" >${muestra}</span><span class="lk-estilo-nombre">${esc(_tr(n))}</span></button>`).join('')}</div></div>`;
            filas.push(opciones('bloqueo_reloj_diseno','Diseño',[['linea','En línea','06:36'],['apilado','Horas y minutos','06<br>36'],['texto','Con palabras','<small>seis<br>y treinta y seis</small>'],['digital','Digital','06 · 36'],['compacto','Compacto','6:36']]),
                opciones('bloqueo_reloj_formato','Formato',[['24h','24 horas','18:36'],['12h','12 horas','6:36 PM']]));
        }
        filas.push(...p.ver.map(([k,label])=>renderRowItem(label,'',renderToggle('lk-'+k,d[k]!==false))));
        if(p.y||p.tam)filas.push(`<div class="detail-item detail-item-row"><span class="ds">${esc(_tr(p.tam?'Arrastra para moverlo; las esquinas cambian el tamaño':'Arrastra para moverlo'))}</span><button type="button" class="btn btn-secondary" id="lk-restablecer">${_tr('Restablecer')}</button></div>`);
        else if(p.tip)filas.push(renderInfoItem(p.tip));
        return renderSection(p.nombre)+renderCard(filas);
    };
    // Guarda solo lo que ha cambiado; si el compositor dice que no, se vuelve
    // a lo de antes en vez de dejar en pantalla algo que no se aplicó.
    const guardar=async cambios=>{
        const antes=Object.fromEntries(Object.keys(cambios).map(k=>[k,d[k]]));
        Object.assign(d,cambios);
        try{await tauriInvoke('bookos_apply_config',{config:cambios});}
        catch(e){Object.assign(d,antes);toast(String(e),'❌');pintar();}
    };
    const enlazar=()=>{
        c.querySelector('.lk-stage').addEventListener('pointerdown',e=>{const stage=e.currentTarget;if(e.target===stage||e.target.classList.contains('ed-bg')||e.target.classList.contains('lk-velo')){sel='';pintar();}});
        c.querySelectorAll('[data-pieza]').forEach(el=>{
            const id=el.dataset.pieza,p=LK_PIEZAS[id];
            el.addEventListener('pointerdown',e=>{
                e.preventDefault();
                if(sel!==id){sel=id;pintar();}
                // Tras pintar, el escenario y la pieza son nodos nuevos.
                const stage=c.querySelector('.lk-stage');
                const pieza=c.querySelector(`[data-pieza="${id}"]`);
                const asa=e.target.closest('[data-asa]')?.dataset.asa;
                const clave=asa?p.tam:p.y;
                if(!clave)return;
                const rectStage=stage.getBoundingClientRect(),altoStage=rectStage.height;
                const claveX=!asa&&p.x&&Number.isFinite(d[p.x])?p.x:null;
                const x0=e.clientX,vx0=claveX?d[claveX]:0;
                const y0=e.clientY,v0=d[clave];
                // Las esquinas de arriba crecen hacia arriba y las de abajo hacia
                // abajo, como al redimensionar cualquier cosa.
                const signo=asa?.startsWith('t')?-1:1;
                let v=v0;
                const mover=ev=>{
                    const dy=(ev.clientY-y0)/altoStage;
                    v=lkLimitar(clave,asa?Math.round(v0+signo*dy*ctx.alto):Math.round((v0+dy)*1000)/1000);
                    v=lkAjustar(d,clave,v,ctx.alto);
                    const vx=claveX?lkLimitar(claveX,Math.round((vx0+(ev.clientX-x0)/rectStage.width)*1000)/1000):vx0;
                    if(v===d[clave]&&(!claveX||vx===d[claveX]))return;
                    d[clave]=v;
                    if(claveX)d[claveX]=vx;
                    const nuevo=document.createElement('div');
                    nuevo.innerHTML=lkMaqueta(d,{...ctx,editable:true,sel});
                    // Solo se cambia el estilo de cada pieza: rehacer el DOM a
                    // mitad del gesto perdería el puntero capturado.
                    nuevo.querySelectorAll('[data-pieza]').forEach(n=>{
                        const viejo=stage.querySelector(`[data-pieza="${n.dataset.pieza}"]`);
                        viejo.style.cssText=n.style.cssText;
                        viejo.querySelectorAll('[style]').forEach((h,i)=>{const nh=n.querySelectorAll('[style]')[i];if(nh)h.style.cssText=nh.style.cssText;});
                    });
                };
                const soltar=()=>{
                    pieza.removeEventListener('pointermove',mover);
                    stage.classList.remove('dragging');
                    const cambios={};
                    if(v!==v0){cambios[clave]=v;d[clave]=v0;}
                    if(claveX&&d[claveX]!==vx0){cambios[claveX]=d[claveX];d[claveX]=vx0;}
                    if(Object.keys(cambios).length)guardar(cambios);
                };
                pieza.setPointerCapture(e.pointerId);
                stage.classList.add('dragging');
                pieza.addEventListener('pointermove',mover);
                pieza.addEventListener('pointerup',soltar,{once:true});
                pieza.addEventListener('pointercancel',soltar,{once:true});
            });
            // Teclado: flechas para subir y bajar, Mayús+flechas para el tamaño.
            el.addEventListener('keydown',async e=>{
                if(e.key==='Enter'||e.key===' '){e.preventDefault();sel=id;pintar();c.querySelector(`[data-pieza="${id}"]`).focus();return;}
                if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
                const horizontal=e.key==='ArrowLeft'||e.key==='ArrowRight';
                const clave=horizontal?p.x:(e.shiftKey?p.tam:p.y);
                if(!clave||d[clave]===undefined)return;
                e.preventDefault();
                const paso=horizontal?(e.key==='ArrowLeft'?-.01:.01):(e.key==='ArrowUp'?-1:1)*(e.shiftKey?-4:.01);
                const v=lkAjustar(d,clave,lkLimitar(clave,Math.round((d[clave]+paso)*1000)/1000),ctx.alto);
                if(v===d[clave])return;
                sel=id;await guardar({[clave]:v});pintar();
                c.querySelector(`[data-pieza="${id}"]`).focus();
            });
        });
        LK_PIEZAS[sel]?.ver.forEach(([k])=>setupToggle('lk-'+k,async v=>{await guardar({[k]:v});pintar();}));
        c.querySelectorAll('[data-reloj-clave]').forEach(b=>b.addEventListener('click',async()=>{
            const cambios={[b.dataset.relojClave]:b.dataset.relojValor};
            const propuesto={...d,...cambios},fecha=propuesto.bloqueo_fecha!==false?LK.fecha*1.3:0;
            const disponible=(d.bloqueo_acceso_y-d.bloqueo_reloj_y)*ctx.alto-8-fecha;
            const factor=(lkAltoReloj(propuesto)-fecha)/propuesto.bloqueo_reloj_tamano;
            if(lkAltoReloj(propuesto)>disponible+fecha)cambios.bloqueo_reloj_tamano=lkLimitar('bloqueo_reloj_tamano',Math.floor(disponible/factor));
            await guardar(cambios);pintar();
        }));
        c.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',async()=>{
            const [,,v]=LK_PRESETS.find(([id])=>id===b.dataset.preset);
            await guardar({...v});pintar();
        }));
        c.querySelectorAll('[data-estilo]').forEach(b=>b.addEventListener('click',async()=>{
            if(b.dataset.estilo===d.bloqueo_reloj_fuente)return;
            await guardar({bloqueo_reloj_fuente:b.dataset.estilo});
            pintar();
        }));
        const grosor=c.querySelector('#lk-grosor');
        if(grosor){
            fillRange(grosor);
            // Mientras se arrastra solo cambia el dibujo; se guarda al soltar,
            // como los gestos de la maqueta.
            grosor.addEventListener('input',()=>{
                fillRange(grosor);
                c.querySelectorAll('.lk-hora,.lk-estilo-muestra').forEach(x=>{x.style.fontWeight=grosor.value;});
            });
            grosor.addEventListener('change',async()=>{await guardar({bloqueo_reloj_grosor:Number(grosor.value)});pintar();});
        }
        c.querySelector('#lk-restablecer')?.addEventListener('click',async()=>{
            const p=LK_PIEZAS[sel];
            const claves=[p.x,p.y,p.tam];
            if(sel==='reloj'&&d.bloqueo_reloj_fuentes)claves.push('bloqueo_reloj_fuente','bloqueo_reloj_grosor');
            if(sel==='reloj'&&d.bloqueo_reloj_diseno!==undefined)claves.push('bloqueo_reloj_diseno','bloqueo_reloj_formato');
            if(sel==='reloj'&&d.bloqueo_reloj_color!==undefined)claves.push('bloqueo_reloj_color');
            await guardar(Object.fromEntries(claves.filter(Boolean).map(k=>[k,LK_DEF[k]])));
            pintar();
        });
    };
    pintar();
}
// Gestos del compositor (bookos-comp/src/gestos.rs). Solo se enseñan: no hay
// claves para cambiarlos, y una ficha sin efecto prometería algo que no hace.
const GESTOS=[
    ['exponer','Ver todas las ventanas','Tres dedos hacia arriba'],
    ['vista','Vista de escritorios','Cuatro dedos hacia arriba'],
    ['escritorio','Cambiar de escritorio','Cuatro dedos hacia los lados'],
    ['despejar','Ver el escritorio','Cuatro dedos hacia abajo'],
    ['launchpad','Abrir el launchpad','Pellizca con cinco dedos'],
];
export async function input(c){
    // Con extremos en palabras, como los del teclado y el dock.
    const ejes=(fila,a,b)=>fila.slice(0,-'</div>'.length)+`<div class="bk-temp-ejes" aria-hidden="true"><span>${esc(_tr(a))}</span><span>${esc(_tr(b))}</span></div></div>`;
    await page(c,'Touchpad y ratón',d=>[
        ['',[
            ejes(range('velocidad_touchpad','Velocidad del touchpad',d.velocidad_touchpad,-1,1,.1,'dec'),'Lenta','Rápida'),
            ejes(range('velocidad_raton','Velocidad del ratón',d.velocidad_raton,-1,1,.1,'dec'),'Lenta','Rápida'),
            toggle('toque_para_clic','Tocar para hacer clic',d.toque_para_clic,'Un toque con un dedo hace clic'),
            ...(d.agitar_cursor!==undefined?[toggle('agitar_cursor','Agitar el ratón para encontrar el cursor',d.agitar_cursor??true,'Agranda el cursor brevemente al agitar el ratón o el touchpad')]:[]),
        ]],
        ['',[
            toggle('scroll_natural','Desplazamiento natural del touchpad',d.scroll_natural,'El contenido sigue el movimiento de los dedos'),
            ...(d.scroll_natural_raton!==undefined?[toggle('scroll_natural_raton','Desplazamiento natural del ratón',d.scroll_natural_raton,'Invierte el sentido de la rueda')]:[]),
        ]],
        ['',GESTOS.map(([id,titulo,como])=>`<div class="detail-item detail-item-row tp-gesto" data-gesto="${id}" tabindex="0"><div class="detail-texts"><span class="dt">${esc(_tr(titulo))}</span><span class="ds">${esc(_tr(como))}</span></div></div>`)],
    ]);
    const tarjetas=[...c.querySelectorAll('.detail-card')];
    if(tarjetas.length<3)return;
    // Como en macOS: la fila bajo el puntero (o con el foco) enseña en bucle
    // qué hace, con el touchpad a la izquierda y su efecto a la derecha.
    const pest=(id,label)=>`<button type="button" class="bk-seg-btn" role="tab" data-tp-pestana="${id}">${esc(_tr(label))}</button>`;
    tarjetas[0].insertAdjacentHTML('beforebegin',`<div class="tp-vista" aria-hidden="true">
        <div class="tp-pad">${'<i class="tp-dedo"></i>'.repeat(4)}</div>
        <div class="tp-pantalla"><div class="tp-doc">${'<span></span>'.repeat(9)}</div><i class="tp-otra"></i><div class="tp-franja">${'<i></i>'.repeat(3)}</div><div class="tp-rejilla">${'<i></i>'.repeat(8)}</div><i class="tp-boton"></i><i class="tp-cursor"></i></div>
    </div>
    <div class="bk-seg tp-pestanas" role="tablist">${pest('apuntar','Apuntar y clic')}${pest('desplazar','Desplazamiento')}${pest('gestos','Más gestos')}</div>`);
    const vista=c.querySelector('.tp-vista');
    const estado=()=>{
        const clave=vista.classList.contains('raton')?'scroll_natural_raton':'scroll_natural';
        vista.classList.toggle('natural',c.querySelector(`[data-toggle="${clave}"]`).classList.contains('active'));
        vista.classList.toggle('sin-toque',!c.querySelector('[data-toggle="toque_para_clic"]').classList.contains('active'));
        const ag=c.querySelector('[data-toggle="agitar_cursor"]');
        if(ag)vista.classList.toggle('sin-agitar',!ag.classList.contains('active'));
    };
    // El recorrido del cursor crece con la velocidad: -1..1 se lleva a 0,6..2,4
    // veces lo que se mueve el dedo.
    const velocidad=el=>vista.style.setProperty('--k',1.5+Number(el.value)*.9);
    const mostrar=(demo,el)=>{
        vista.dataset.demo=demo;
        vista.classList.toggle('raton',el.dataset.toggle==='scroll_natural_raton');
        if(demo==='scroll')estado();
        if(demo==='velocidad')velocidad(el);
    };
    const fila=(el,demo)=>{
        const f=el.closest('.detail-item');
        f.addEventListener('mouseenter',()=>mostrar(demo,el));
        f.addEventListener('focusin',()=>mostrar(demo,el));
    };
    for(const [clave,demo] of Object.entries({velocidad_touchpad:'velocidad',velocidad_raton:'velocidad',toque_para_clic:'toque',agitar_cursor:'agitar',scroll_natural:'scroll',scroll_natural_raton:'scroll'})){
        const el=c.querySelector(`[data-config="${clave}"],[data-toggle="${clave}"]`);
        if(!el)continue;
        fila(el,demo);
        if(el.type==='range')el.addEventListener('input',()=>velocidad(el));
        // Después del click de setupToggle, que es quien cambia la clase.
        else el.addEventListener('click',()=>requestAnimationFrame(estado));
    }
    c.querySelectorAll('.tp-gesto').forEach(el=>fila(el,el.dataset.gesto));
    // Cada pestaña abre con la demo de su primera fila: cambiar de pestaña y
    // seguir viendo la animación de la anterior despistaba.
    const PRIMERA={apuntar:'velocidad',desplazar:'scroll',gestos:'exponer'};
    const abrir=id=>{
        const n=Object.keys(PRIMERA).indexOf(id);
        tarjetas.forEach((t,i)=>{t.hidden=i!==n;});
        c.querySelectorAll('[data-tp-pestana]').forEach(b=>{const on=b.dataset.tpPestana===id;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));});
        mostrar(PRIMERA[id],c.querySelector('[data-config="velocidad_touchpad"]'));
    };
    c.querySelectorAll('[data-tp-pestana]').forEach(b=>b.addEventListener('click',()=>abrir(b.dataset.tpPestana)));
    estado();
    abrir('apuntar');
}
// La pestaña de los pasos sobrevive a volver a abrir la página.
let pestanaPasos='volumen';
export async function keyboard(c){
    let layouts=[],sistema='';
    try{layouts=JSON.parse(await tauriInvoke('list_keymaps_pretty'));}catch{}
    // Sin `teclado` en la config el compositor usa la del sistema; sin esto el
    // menú salía vacío porque ningún id coincidía con null.
    try{sistema=JSON.parse(await tauriInvoke('get_locale_info')).keymap.split(',')[0].trim();}catch{}
    // Los extremos con palabras, como el tamaño del dock: «600 ms» solo no
    // dice hacia dónde mover el deslizador.
    const ejes=(fila,a,b)=>fila.slice(0,-'</div>'.length)+`<div class="bk-temp-ejes" aria-hidden="true"><span>${esc(_tr(a))}</span><span>${esc(_tr(b))}</span></div></div>`;
    await page(c,'Teclado',d=>[
        ['',[
            ejes(range('teclado_velocidad','Velocidad de repetición',d.teclado_velocidad??25,0,60,1,'rep'),'Apagada','Rápida'),
            ejes(range('teclado_retardo','Retardo hasta repetir',d.teclado_retardo??600,150,1500,50,'ms'),'Corto','Largo'),
            // Cada cliente repite con lo que le dijo el compositor al recibir
            // el foco; aquí se prueba al momento porque el compositor reenvía
            // el cambio a los clientes ya abiertos.
            `<div class="detail-item"><input type="text" class="tec-prueba" placeholder="${esc(_tr('Mantén una tecla aquí para probar'))}" aria-label="${esc(_tr('Prueba de repetición'))}"></div>`,
        ]],
        ['Entrada de texto',[select('teclado','Distribución',d.teclado||sistema,layouts.map(x=>[x.id,x.name]))]],
        ...(d.brillo_automatico_teclado!==undefined?[['Retroiluminación',[
            toggle('brillo_automatico_teclado','Ajustar el brillo del teclado automáticamente',d.brillo_automatico_teclado,'Usa el sensor de luz ambiental para regular la retroiluminación del teclado'),
        ]]]:[]),
        // Lo que mueve cada pulsación de las teclas de volumen y brillo y
        // cada repetición al mantenerlas (unas diez por segundo). Lo lee el
        // compositor de panel.conf.
        // Pestañas Volumen | Brillo como en Sonido (Salida | Entrada): las dos
        // teclas tienen los mismos dos pasos y juntas serían cuatro filas casi
        // iguales.
        ['Teclas de volumen y brillo',[
            `<div class="detail-item"><div class="bk-seg pasos-pestanas" role="tablist">${['volumen','brillo'].map(id=>`<button type="button" class="bk-seg-btn${pestanaPasos===id?' active':''}" role="tab" aria-selected="${pestanaPasos===id}" data-pestana="${id}">${_tr(id==='volumen'?'Volumen':'Brillo')}</button>`).join('')}</div></div>`,
            ...['volumen','brillo'].map(id=>`<div data-panel="${id}"${pestanaPasos===id?'':' hidden'}>${[
                stepper(`${id}_paso`,'Al pulsar','Cuánto cambia con cada pulsación · de 1 a 10 %',d[`${id}_paso`]??5,1,10),
                stepper(`${id}_paso_mantener`,'Al mantener','Cuánto cambia en cada repetición, unas diez por segundo · de 1 a 30 %',d[`${id}_paso_mantener`]??2,1,30),
            ].join('')}</div>`),
        ]],
        ['Atajos',[renderNavRow('Atajos y remapeo de teclas','Cambia lo que hace cada tecla en la app Teclas',{id:'tec-atajos'})]],
    ]);
    cablearStepper(c);
    c.querySelectorAll('[data-pestana]').forEach(b=>b.addEventListener('click',()=>{
        pestanaPasos=b.dataset.pestana;
        c.querySelectorAll('[data-pestana]').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-selected',String(on));});
        c.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==pestanaPasos;});
    }));
    c.querySelector('#tec-atajos')?.addEventListener('click',async()=>{
        try{await tauriInvoke('open_teclas');}catch(e){toast(String(e),'❌');}
    });
}
// Un escritorio en miniatura con panel, ventana y dock: lo comparten las
// fichas de minimizar y las de cada escritorio.
const escritorioMini=(clase,conVentana=true,materialVariable=false)=>`<span class="ap-mini ${clase}"${materialVariable?' data-vista-material':''}><span class="ap-panel"></span>${conVentana?ventana:''}<span class="ap-dock"><i></i><i></i><i></i><i></i></span></span>`;
// Solo lo que el escritorio cumple de verdad. El servidor de avisos
// (bookos-comp/src/notificaciones.rs) no tiene ajustes por aplicación, ni
// sonido, ni avisos en la pantalla de bloqueo: copiar esas filas de macOS
// sería poner interruptores que no hacen nada. Los tiempos y la posición del
// aviso están fijos en bookos-shell/src/toast.rs; se cuentan, no se ajustan.
const MODOS_CONC=[
    ['','Desactivado','Recibe todas las notificaciones'],
    ['trabajo','Trabajo','Solo avisos de las apps permitidas para trabajo'],
    ['estudio','Estudio','Solo avisos de las apps permitidas para estudio'],
    ['juego','Juego','Solo avisos de las apps permitidas mientras juegas'],
    ['no_molestar','No molestar','Bloquea avisos no urgentes'],
];
const MODOS_CONC_EDIT=MODOS_CONC.filter(([id])=>id!=='');
function clonarPermitidas(raw){
    const mapa={};
    if(raw&&typeof raw==='object'&&!Array.isArray(raw)){
        for(const [k,v] of Object.entries(raw)){
            if(Array.isArray(v))mapa[k]=v.map(String);
        }
    }
    return mapa;
}
export async function notifications(c){
    c.innerHTML=renderHeader('Notificaciones')+renderSkeleton(2);
    const [d,fondo,ajuste,dnd]=await Promise.all([
        config().catch(()=>({})),
        fondoMiniatura(),
        getSetting('UpdateNotifications','true'),
        tauriInvoke('get_dnd_status').then(parseServiceResult).catch(e=>({error:String(e)})),
    ]);
    const oscuro=d.tema_efectivo==='oscuro';
    const tono=`${oscuro?'oscuro':'claro'} ${d.efectos==='reducidos'?'solido':'cristal'}`;
    // La misma miniatura de escritorio que Apariencia, con la campana en el
    // panel y el aviso arriba a la derecha, donde lo pone toast.rs.
    const mini=clase=>`<span class="ap-mini ${tono} ${clase}"><span class="ap-panel"><span class="ap-campana"></span></span>${ventana}<span class="ap-aviso"><i></i><span class="ap-linea"></span><span class="ap-linea corta"></span></span><span class="ap-dock"><i></i><i></i><i></i><i></i></span></span>`;
    let silencio=dnd.error?null:dnd.dnd_active;
    const hayConc=d.modo_concentracion!==undefined||d.concentracion_auto_juego!==undefined||d.concentracion_permitidas!==undefined;
    let modoConc=typeof d.modo_concentracion==='string'?d.modo_concentracion:'';
    let modoEdit=MODOS_CONC_EDIT.some(([id])=>id===modoConc)?modoConc:'trabajo';
    let permitidas=clonarPermitidas(d.concentracion_permitidas);
    const haySilenciadas=Array.isArray(d.notificaciones_silenciadas);
    let silenciadas=haySilenciadas?d.notificaciones_silenciadas.map(String):[];
    const nombreModo=id=>{const m=MODOS_CONC.find(([k])=>k===id);return m?_tr(m[1]):id;};
    const renderPermitidasHtml=()=>{
        const lista=permitidas[modoEdit]||[];
        if(!lista.length)return `<span class="ds noti-empty">${_tr('No hay aplicaciones permitidas para este modo.')}</span>`;
        return `<div class="noti-chips">${lista.map((app,i)=>`<span class="noti-chip"><span class="noti-chip-name">${esc(app)}</span><button type="button" class="noti-chip-rm" data-perm-rm="${i}" aria-label="${esc(_tr('Quitar'))} ${esc(app)}" title="${esc(_tr('Quitar'))}">×</button></span>`).join('')}</div>`;
    };
    const renderSilenciadasHtml=()=>{
        if(!silenciadas.length)return `<span class="ds noti-empty">${_tr('No hay aplicaciones silenciadas.')}</span>`;
        return `<div class="noti-app-list">${silenciadas.map((app,i)=>`<div class="noti-app-row"><span class="noti-app-name">${esc(app)}</span><button type="button" class="btn btn-secondary btn-sm" data-mute-rm="${i}">${_tr('Quitar silencio')}</button></div>`).join('')}</div>`;
    };
    // Las listas de apps se editan rara vez y doblaban la página: plegadas tras
    // su cabecera, como la paleta de Fondos.
    const plegable=(id,titulo,cuerpo)=>`<button type="button" class="section-header dyn-desplegar" aria-expanded="false" aria-controls="${id}" data-plegar>
            <span>${_tr(titulo)}</span>${chevron()}
        </button>
        <div class="theme-block" id="${id}" hidden>${cuerpo}</div>`;
    const seccionConc=hayConc?`${renderSection('Concentración')}
        <div class="theme-block">
            ${d.modo_concentracion!==undefined?renderRowItem('Modo de concentración','Silencia avisos salvo de las aplicaciones permitidas',`<button type="button" class="bk-select" id="noti-modo-btn" data-value="${esc(modoConc)}" aria-haspopup="listbox"><span>${esc(nombreModo(modoConc))}</span></button>`):''}
            ${d.concentracion_auto_juego!==undefined?toggle('concentracion_auto_juego','Activar concentración automáticamente a pantalla completa',d.concentracion_auto_juego??true,'Activa el modo Juego al abrir una app o juego a pantalla completa'):''}
        </div>
        ${d.concentracion_permitidas!==undefined?plegable('noti-perm-panel','Aplicaciones permitidas',`
            <div class="ap-cab"><span class="ds">${_tr('Sus avisos pasan aunque este modo esté activo')}</span></div>
            <div class="bk-seg noti-modos-seg" role="tablist" aria-label="${esc(_tr('Modos de concentración'))}">${MODOS_CONC_EDIT.map(([id,lbl])=>`<button type="button" class="bk-seg-btn${id===modoEdit?' active':''}" role="tab" aria-selected="${id===modoEdit}" data-conc-tab="${id}">${_tr(lbl)}</button>`).join('')}</div>
            <div id="noti-perm-list">${renderPermitidasHtml()}</div>
            <div class="noti-add-row"><input type="text" class="noti-input" id="noti-perm-in" placeholder="${esc(_tr('Nombre de la aplicación'))}" aria-label="${esc(_tr('Añadir aplicación permitida'))}"><button type="button" class="btn btn-primary btn-sm" id="noti-perm-add">${_tr('Añadir')}</button></div>`):''}`:'';
    const seccionSilenciadas=haySilenciadas?plegable('noti-mute-panel','Aplicaciones silenciadas',`
            <div class="ap-cab"><span class="ds">${_tr('Sus avisos no aparecen en pantalla. También puedes gestionarlas desde el menú ⋯ de las notificaciones del panel.')}</span></div>
            <div class="noti-add-row"><input type="text" class="noti-input" id="noti-mute-in" placeholder="${esc(_tr('Nombre de la aplicación'))}" aria-label="${esc(_tr('Añadir aplicación silenciada'))}"><button type="button" class="btn btn-primary btn-sm" id="noti-mute-add">${_tr('Añadir')}</button></div>
            <div id="noti-muted-list">${renderSilenciadasHtml()}</div>`):'';
    c.innerHTML=renderHeader('Notificaciones')+`<div class="ap" style="--ap-acento:${colorAcento(d.acento,oscuro)}${fondo?`;--ap-fondo:url('${esc(fondo)}')`:''}">
        <div class="theme-block">
            <div class="ap-cab"><span class="dt">${_tr('Avisos')}</span><span class="ds">${_tr('Salen arriba a la derecha y se guardan en la campana del panel, que conserva los 20 últimos. Pasa el puntero por encima para verlo.')}</span></div>
            ${dnd.error?renderInfoItem('No molestar no disponible',esc(dnd.error)):`
            <div class="ap-opciones" role="radiogroup" aria-label="${esc(_tr('Avisos'))}">
                ${opcion('silencio','false','En pantalla',String(silencio),mini('avisa'))}
                ${opcion('silencio','true','No molestar',String(silencio),mini('calla'))}
            </div>
            <span class="ds ap-pie">${_tr('Con No molestar los avisos van directos a la campana; los urgentes salen igualmente. Para silenciar solo 1, 4 u 8 horas, abre la campana.')}</span>`}
            <div class="theme-block-divider"></div>
            ${renderRowItem('Probar un aviso','Se ven hasta tres a la vez, unos 5 segundos; los urgentes, 10.',`<button type="button" class="btn btn-secondary btn-sm" id="noti-probar">${_tr('Probar')}</button>`)}
        </div>
        ${seccionConc}
        ${seccionSilenciadas}
        <div class="theme-block">
            ${toggle('UpdateNotifications','Avisos de actualizaciones',ajuste!=='false','Ajustes avisa cuando hay una versión nueva de BookOS.')}
        </div>
    </div>`;
    c.querySelectorAll('[data-plegar]').forEach(b=>b.addEventListener('click',()=>{
        const abrir=b.getAttribute('aria-expanded')!=='true';
        b.setAttribute('aria-expanded',String(abrir));
        c.querySelector('#'+b.getAttribute('aria-controls')).hidden=!abrir;
    }));
    const syncModoEdit=id=>{
        if(!MODOS_CONC_EDIT.some(([k])=>k===id))return;
        modoEdit=id;
        c.querySelectorAll('[data-conc-tab]').forEach(b=>{
            const on=b.dataset.concTab===modoEdit;
            b.classList.toggle('active',on);
            b.setAttribute('aria-selected',String(on));
        });
        const pl=c.querySelector('#noti-perm-list');
        if(pl)pl.innerHTML=renderPermitidasHtml();
    };
    c.querySelectorAll('[data-silencio]').forEach(b=>b.addEventListener('click',async()=>{
        const valor=b.dataset.silencio==='true',antes=silencio;
        if(valor===antes)return;
        marcar(c,'silencio',valor);silencio=valor;
        try{
            parseServiceResult(await tauriInvoke('toggle_dnd',{enable:valor}));
            const d2=await config().catch(()=>null);
            if(d2&&typeof d2.modo_concentracion==='string'){
                modoConc=d.modo_concentracion=d2.modo_concentracion;
                const mb=c.querySelector('#noti-modo-btn');
                if(mb){mb.dataset.value=modoConc;mb.querySelector('span').textContent=nombreModo(modoConc);}
            }
        }
        catch(e){marcar(c,'silencio',antes);silencio=antes;toast(String(e),'❌');}
    }));
    const modoBtn=c.querySelector('#noti-modo-btn');
    modoBtn?.addEventListener('click',()=>{
        popoverSelect(modoBtn.closest('.detail-item'),{
            title:_tr('Modo de concentración'),
            options:MODOS_CONC.map(([val,label,sub])=>({val,label:esc(_tr(label)),sub:esc(_tr(sub))})),
            current:modoConc,
            onSelect:async val=>{
                if(val===modoConc)return;
                modoBtn.disabled=true;
                try{
                    await save({modo_concentracion:val});
                    modoConc=d.modo_concentracion=val;
                    modoBtn.dataset.value=val;
                    modoBtn.querySelector('span').textContent=nombreModo(val);
                    syncModoEdit(val);
                    const dnd2=await tauriInvoke('get_dnd_status').then(parseServiceResult).catch(()=>null);
                    if(dnd2&&typeof dnd2.dnd_active==='boolean'){silencio=dnd2.dnd_active;marcar(c,'silencio',silencio);}
                }catch(e){toast(String(e),'❌');}
                finally{modoBtn.disabled=false;}
            },
        });
    });
    if(d.concentracion_auto_juego!==undefined){
        setupToggle('concentracion_auto_juego',async active=>{
            await save({concentracion_auto_juego:active});
            d.concentracion_auto_juego=active;
        });
    }
    c.querySelectorAll('[data-conc-tab]').forEach(b=>b.addEventListener('click',()=>syncModoEdit(b.dataset.concTab)));
    const validarApp=(input,lista)=>{
        const nombre=input.value.trim();
        if(!nombre)return null;
        if(nombre.includes(',')){toast(_tr('El nombre no puede contener comas'),'⚠');return null;}
        if(lista.some(x=>x.toLowerCase()===nombre.toLowerCase())){toast(_tr('Esa aplicación ya está en la lista'),'ℹ');input.value='';return null;}
        return nombre;
    };
    const permIn=c.querySelector('#noti-perm-in'),permAdd=c.querySelector('#noti-perm-add'),permList=c.querySelector('#noti-perm-list');
    const guardarPermitidas=async(nextList,clearInput=false)=>{
        const nextMap=clonarPermitidas(permitidas);
        nextMap[modoEdit]=nextList;
        if(permAdd)permAdd.disabled=true;
        try{
            await save({concentracion_permitidas:nextMap});
            permitidas=d.concentracion_permitidas=nextMap;
            if(clearInput&&permIn)permIn.value='';
            if(permList)permList.innerHTML=renderPermitidasHtml();
        }catch(e){toast(String(e),'❌');}
        finally{if(permAdd)permAdd.disabled=false;}
    };
    const addPerm=()=>{
        if(!permIn)return;
        const actual=permitidas[modoEdit]||[];
        const nombre=validarApp(permIn,actual);
        if(!nombre)return;
        return guardarPermitidas([...actual,nombre],true);
    };
    permAdd?.addEventListener('click',addPerm);
    permIn?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addPerm();}});
    permList?.addEventListener('click',e=>{
        const btn=e.target.closest('[data-perm-rm]');if(!btn)return;
        const idx=Number(btn.dataset.permRm);
        const actual=permitidas[modoEdit]||[];
        return guardarPermitidas(actual.filter((_,i)=>i!==idx));
    });
    const muteIn=c.querySelector('#noti-mute-in'),muteAdd=c.querySelector('#noti-mute-add'),muteList=c.querySelector('#noti-muted-list');
    const guardarSilenciadas=async(next,clearInput=false)=>{
        if(muteAdd)muteAdd.disabled=true;
        try{
            await save({notificaciones_silenciadas:next});
            silenciadas=d.notificaciones_silenciadas=next;
            if(clearInput&&muteIn)muteIn.value='';
            if(muteList)muteList.innerHTML=renderSilenciadasHtml();
        }catch(e){toast(String(e),'❌');}
        finally{if(muteAdd)muteAdd.disabled=false;}
    };
    const addMute=()=>{
        if(!muteIn)return;
        const nombre=validarApp(muteIn,silenciadas);
        if(!nombre)return;
        return guardarSilenciadas([...silenciadas,nombre],true);
    };
    muteAdd?.addEventListener('click',addMute);
    muteIn?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addMute();}});
    muteList?.addEventListener('click',e=>{
        const btn=e.target.closest('[data-mute-rm]');if(!btn)return;
        const idx=Number(btn.dataset.muteRm);
        return guardarSilenciadas(silenciadas.filter((_,i)=>i!==idx));
    });
    if(hayConc||haySilenciadas){
        const refrescarNoti=async()=>{
            if(document.hidden)return;
            if(!c.querySelector('#noti-muted-list')&&!c.querySelector('#noti-perm-list')&&!c.querySelector('#noti-modo-btn'))return;
            try{
                const [d2,dnd2]=await Promise.all([
                    config().catch(()=>null),
                    tauriInvoke('get_dnd_status').then(parseServiceResult).catch(()=>null),
                ]);
                if(!c.querySelector('#noti-muted-list')&&!c.querySelector('#noti-perm-list')&&!c.querySelector('#noti-modo-btn'))return;
                if(dnd2&&typeof dnd2.dnd_active==='boolean'){silencio=dnd2.dnd_active;marcar(c,'silencio',silencio);}
                if(d2){
                    Object.assign(d,d2);
                    if(typeof d2.modo_concentracion==='string'){
                        modoConc=d2.modo_concentracion;
                        const mb=c.querySelector('#noti-modo-btn');
                        if(mb){mb.dataset.value=modoConc;mb.querySelector('span').textContent=nombreModo(modoConc);}
                    }
                    if(typeof d2.concentracion_auto_juego==='boolean'){
                        const jt=c.querySelector('[data-toggle="concentracion_auto_juego"]');
                        if(jt&&!jt.dataset.pending){jt.classList.toggle('active',d2.concentracion_auto_juego);jt.setAttribute('aria-checked',String(d2.concentracion_auto_juego));}
                    }
                    if(d2.concentracion_permitidas&&typeof d2.concentracion_permitidas==='object'){
                        permitidas=clonarPermitidas(d2.concentracion_permitidas);
                        const pl=c.querySelector('#noti-perm-list');
                        if(pl)pl.innerHTML=renderPermitidasHtml();
                    }
                    if(Array.isArray(d2.notificaciones_silenciadas)){
                        silenciadas=d2.notificaciones_silenciadas.map(String);
                        const ml=c.querySelector('#noti-muted-list');
                        if(ml)ml.innerHTML=renderSilenciadasHtml();
                    }
                }
            }catch{}
        };
        const onVis=()=>{if(!document.hidden)refrescarNoti();};
        document.addEventListener('visibilitychange',onVis);
        window.addEventListener('focus',refrescarNoti);
        (window._pageCleanups ||= []).push(()=>{
            document.removeEventListener('visibilitychange',onVis);
            window.removeEventListener('focus',refrescarNoti);
        });
    }
    setupToggle('UpdateNotifications',active=>setSetting('UpdateNotifications',String(active)));
    const probar=c.querySelector('#noti-probar');
    probar.addEventListener('click',async()=>{
        probar.disabled=true;
        try{
            await tauriInvoke('probar_notificacion',{titulo:_tr('Así se ven los avisos'),cuerpo:_tr('Este es un aviso de prueba de Ajustes.')});
            // Con No molestar el aviso no sale en pantalla: sin esta pista
            // parece que el botón no funciona.
            if(silencio)toast(_tr('No molestar está activado: el aviso está en la campana.'));
        }catch(e){toast(String(e),'❌');}
        finally{probar.disabled=false;}
    });
}
export async function home(c){
    c.innerHTML=renderHeader('Escritorio')+renderSkeleton(3);
    let d;
    try{d=await config();}
    catch(e){c.innerHTML=renderHeader('Escritorio')+renderInfoItem('No se pudo leer la configuración de BookOS',esc(String(e)));return;}
    const pinned=d.dock||[];
    const [fondo,rutas]=await Promise.all([
        fondoMiniatura(),
        tauriInvoke('resolver_iconos',{nombres:pinned.map(l=>l.icono||'')}).then(JSON.parse).catch(()=>[]),
    ]);
    let n=d.escritorios;
    const names=Array.from({length:5},(_,i)=>d.nombres_escritorios?.[i]||`Escritorio ${i+1}`);
    // `dock_esquiva` llegó a GetConfig en el mismo cambio que hizo que el
    // compositor aplique en vivo el número de escritorios: sirve para saber
    // si hace falta avisar de que se aplica al volver a iniciar sesión.
    const enVivo=d.dock_esquiva!==undefined;
    const oscuro=d.tema_efectivo==='oscuro',claroOscuro=oscuro?'oscuro':'claro';
    const usaCristal=()=>d.superficies==='cristal'&&d.efectos!=='reducidos'&&!d.alto_contraste&&!d.bajo_consumo;
    const tono=()=>`${claroOscuro} ${usaCristal()?'cristal':'solido'}`;
    const actualizarVistaMaterial=()=>c.querySelectorAll('[data-vista-material]').forEach(v=>{
        const cristal=usaCristal();
        v.classList.toggle('cristal',cristal);
        v.classList.toggle('solido',!cristal);
    });
    let minimizar=d.efectos==='reducidos'?'ninguna':d.genio!==false?'genio':'escala';
    const size=d.dock_tamano??50;
    // Los lanzadores fijados de verdad. El launchpad es un icono del propio
    // compositor que no está instalado en ningún tema: va una copia en assets.
    // Lo que no se encuentre sale como inicial sobre un color.
    const cols=['var(--blue)','var(--green)','var(--orange)','var(--red)','var(--yellow)'];
    const tiles=(pinned.length?pinned.slice(0,7):[{},{},{},{},{}]).map((l,i)=>{
        const url=l.app_id==='launchpad'?`./assets/apps/launchpad-${oscuro?'oscuro':'claro'}.svg`:appIconUrl(l.app_id,rutas[i]);
        return url?`<i class="con-icono"><img src="${esc(url)}" alt=""></i>`
            :`<i style="background:${cols[i%cols.length]}">${esc((l.etiqueta||'').trim().charAt(0).toUpperCase())}</i>`;
    }).join('');
    const dots=Array.from({length:5},(_,i)=>`<b${i<n?'':' hidden'}${i===0?' class="on"':''}></b>`).join('');
    const seg=[1,2,3,4,5].map(v=>`<button type="button" class="bk-seg-btn${v===n?' active':''}" data-desk="${v}" aria-pressed="${v===n}">${v}</button>`).join('');
    const tamano=range('dock_tamano','Tamaño',size,32,80,1,'px');
    // Tres tamaños y no un deslizador: el alto final lo ajusta el compositor
    // al alto de la pantalla, y un número en px no se cumpliría.
    let panelTam=d.panel_tamano||'mediano';
    const altosPanel={pequeno:28,mediano:34,grande:40};
    const segPanel=[['pequeno','Pequeña'],['mediano','Mediana'],['grande','Grande']].map(([v,t])=>`<button type="button" class="bk-seg-btn${v===panelTam?' active':''}" data-panel-tam="${v}" aria-pressed="${v===panelTam}">${esc(_tr(t))}</button>`).join('');
    const APERTURA_OPCIONES=[
        ['normal','Normal','Tamaño flotante por defecto'],
        ['maximizada','Maximizada','Ocupa el área útil respetando panel y dock'],
        ['pantalla_completa','Pantalla completa','Pantalla completa real, sin panel ni dock'],
    ];
    let apertura=APERTURA_OPCIONES.some(([id])=>id===d.apertura_ventanas)?d.apertura_ventanas:'normal';
    const descApertura=v=>(APERTURA_OPCIONES.find(([id])=>id===v)||APERTURA_OPCIONES[0])[2];
    const segApertura=APERTURA_OPCIONES.map(([v,lbl])=>`<button type="button" class="bk-seg-btn${v===apertura?' active':''}" role="radio" aria-checked="${v===apertura}" data-apertura="${v}">${esc(_tr(lbl))}</button>`).join('');
    // Los widgets de la barra: la lista es de izquierda a derecha y el último
    // queda pegado a la esquina. Ocultar es sacarlo de la lista; añadir, meterlo
    // al final.
    // El compositor no publica su orden de fábrica, solo el catálogo; este es el
    // de `Config::default` en bookos-shell/src/config.rs y hay que mantenerlos
    // a la par.
    const WIDGETS_DEFECTO=['escritorios','privacidad','bateria','bluetooth','red','volumen','brillo','usuarios','notificaciones','control','reloj'];
    // widgetsBarra es el borrador; solo `Aplicar` lo guarda. widgetsGuardados
    // es lo que el compositor tiene ahora.
    let widgetsGuardados=Array.isArray(d.derecha)?[...d.derecha]:[];
    let widgetsBarra=[...widgetsGuardados];
    const mismaLista=(a,b)=>a.length===b.length&&a.every((w,i)=>w===b[i]);
    const hayWidgets=Array.isArray(d.widgets_disponibles);
    const nombreWidget=w=>_tr((WIDGETS_BARRA[w]||[w])[0]);
    const textosWidget=w=>{
        const desc=(WIDGETS_BARRA[w]||[])[1];
        return `<div class="detail-texts"><span class="dt">${esc(nombreWidget(w))}</span>${desc?`<span class="ds">${esc(_tr(desc))}</span>`:''}</div>`;
    };
    const chipWidget=(w,conNombre)=>{
        const desc=(WIDGETS_BARRA[w]||[])[1];
        const nombre=nombreWidget(w);
        return `<button type="button" class="pw-chip" data-w="${esc(w)}" aria-label="${esc(nombre)}" title="${esc(desc?`${nombre} · ${_tr(desc)}`:nombre)}">${ICONO_WIDGET[w]||''}${conNombre||!ICONO_WIDGET[w]?`<span class="pw-nom">${esc(nombre)}</span>`:''}</button>`;
    };
    const htmlWidgets=()=>{
        const libres=d.widgets_disponibles.filter(w=>!widgetsBarra.includes(w));
        const porDefecto=mismaLista(widgetsBarra,WIDGETS_DEFECTO);
        const sinCambios=mismaLista(widgetsBarra,widgetsGuardados);
        return `<div class="detail-item detail-item-row pw-cab"><div class="detail-texts"><span class="dt">${esc(_tr('Widgets'))}</span><span class="ds">${esc(_tr('Arrastra los widgets para ordenarlos en la barra, de izquierda a derecha; el último queda pegado a la esquina. Suéltalos en la caja de abajo para quitarlos y arrástralos de ahí a la barra para añadirlos. Los cambios no se aplican hasta pulsar Aplicar.'))}</span></div><div class="pw-botones"><button type="button" class="btn btn-secondary" id="pw-restablecer"${porDefecto?' disabled':''}>${esc(_tr('Restablecer'))}</button><button type="button" class="btn btn-primary" id="pw-aplicar"${sinCambios?' disabled':''}>${esc(_tr('Aplicar'))}</button></div></div>
            <div class="vista-mat esc-vista pw-vista ${tono()}" data-vista-material><div class="mat esc-panel pw-zona pw-zona-barra" data-zona="barra" style="--alto:${altosPanel[panelTam]}px">${widgetsBarra.map(w=>chipWidget(w)).join('')}<span class="pw-pista">${esc(_tr('La barra no lleva ningún widget. Arrastra uno aquí.'))}</span></div></div>
            <div class="pw-zona" data-zona="libres">${libres.map(w=>chipWidget(w,true)).join('')}<span class="pw-pista">${esc(_tr('Todos los widgets están en la barra.'))}</span></div>`;
    };
    const ejes=`<div class="bk-temp-ejes" aria-hidden="true"><span>${esc(_tr('Pequeño'))}</span><span>${esc(_tr('Grande'))}</span></div>`;
    const escritorios=names.map((nm,i)=>`<div class="esc-escritorio"${i<n?'':' hidden'}>
        ${escritorioMini(tono(),false,true)}
        <input class="esc-nombre" data-i="${i}" maxlength="24" value="${esc(nm)}" aria-label="${esc(_tr('Nombre del escritorio'))} ${i+1}">
    </div>`).join('');
    c.innerHTML=renderHeader('Escritorio')+`<div class="ap esc" style="--ap-acento:${colorAcento(d.acento,oscuro)};--esc-alto-panel:${altosPanel[panelTam]}px;${estiloMaterial(d.cristal_transparencia??50)}${fondo?`;--ap-fondo:url('${esc(fondo)}')`:''}">
        <div class="vista-mat esc-vista ${tono()}" data-vista-material aria-hidden="true">
            <div class="mat esc-panel" style="height:${altosPanel[panelTam]}px"><div class="dock-desks">${dots}</div><span class="dock-desk-name">${esc(names[0])}</span></div>
            <div class="mat dock-bar" style="--dock:${size}px">${tiles}</div>
        </div>
        ${renderSection('Dock')}
        <div class="theme-block">
            ${tamano.slice(0,-'</div>'.length)+ejes+'</div>'}
            <div class="ap-cab"><span class="dt">${_tr('Animación al minimizar')}</span><span class="ds">${_tr('Pasa el puntero por encima para verla. «Sin animación» también quita el desenfoque del panel y del dock.')}</span></div>
            <div class="ap-opciones" role="radiogroup" aria-label="${esc(_tr('Animación al minimizar'))}">
                ${opcion('minimizar','genio','Efecto genio',minimizar,escritorioMini(`${tono()} genio`,true,true))}
                ${opcion('minimizar','escala','Efecto escala',minimizar,escritorioMini(`${tono()} escala`,true,true))}
                ${opcion('minimizar','ninguna','Sin animación',minimizar,escritorioMini(`${claroOscuro} solido sin-animacion`))}
            </div>
            ${enVivo?`<div class="theme-block-divider"></div>
            ${toggle('dock_esquiva','Ocultar el dock automáticamente',d.dock_esquiva,'Se aparta cuando una ventana llega a él y vuelve al llevar el puntero abajo · Meta+Alt+D')}
            ${toggle('panel_esquiva','Ocultar la barra superior automáticamente',d.panel_esquiva,'Igual que el dock, pero arriba · Meta+Alt+B')}`:''}
        </div>
        ${d.panel_tamano!==undefined?`${renderSection('Barra superior')}
        <div class="theme-block">
            ${renderRowItem('Tamaño','Se adapta también al alto de la pantalla',`<div class="bk-seg" data-seg-panel role="group" aria-label="${esc(_tr('Tamaño de la barra superior'))}">${segPanel}</div>`)}
            ${hayWidgets?`<div id="pw-lista">${htmlWidgets()}</div>`
                :renderInfoItem('Elegir los widgets de la barra necesita el escritorio actualizado','El escritorio que está corriendo no los ofrece. Actualízalo y vuelve a iniciar sesión.')}
        </div>`:''}
        ${d.apertura_ventanas!==undefined?`${renderSection('Ventanas')}
        <div class="theme-block">
            <div class="ap-cab"><span class="dt">${_tr('Apertura de ventanas')}</span><span class="ds" id="esc-apertura-desc">${esc(_tr(descApertura(apertura)))}</span></div>
            <div class="bk-seg esc-apertura-seg" data-seg-apertura role="radiogroup" aria-label="${esc(_tr('Apertura de ventanas'))}">${segApertura}</div>
        </div>`:''}
        ${renderSection('Escritorios')}
        <div class="theme-block">
            <div class="ap-cab esc-cab"><span class="dt">${_tr('Número de escritorios')}</span><div class="bk-seg" data-seg-desks role="group" aria-label="${esc(_tr('Número de escritorios'))}">${seg}</div></div>
            <div class="esc-escritorios">${escritorios}</div>
        </div>
        <p class="page-foot">${enVivo?'':_tr('El número de escritorios se aplica al volver a iniciar sesión.')+' '}${_tr('Los lanzadores se fijan y se retiran desde el dock o el launchpad.')}</p>
    </div>`;
    // Tres fichas para dos claves: el compositor no tiene «minimizar sin
    // animación» suelto, se lo salta cuando los efectos están reducidos
    // (bookos-comp/src/ventanas.rs). Por eso esta es la única ficha de
    // `efectos`: Apariencia tenía otra igual con otro nombre.
    c.querySelectorAll('[data-minimizar]').forEach(b=>b.addEventListener('click',async()=>{
        const valor=b.dataset.minimizar,antes=minimizar;
        if(valor===antes)return;
        const cambios=valor==='ninguna'?{efectos:'reducidos'}:{genio:valor==='genio',efectos:'completos'};
        marcar(c,'minimizar',valor);minimizar=valor;
        try{await save(cambios);Object.assign(d,cambios);actualizarVistaMaterial();}
        catch(e){marcar(c,'minimizar',antes);minimizar=antes;toast(String(e),'❌');}
    }));
    const bar=c.querySelector('.dock-bar'),slider=c.querySelector('[data-config="dock_tamano"]'),valor=slider.closest('.bk-slider-row').querySelector('.ds');
    fillRange(slider);
    slider.addEventListener('input',()=>{fillRange(slider);valor.textContent=formats.px(Number(slider.value));bar.style.setProperty('--dock',`${slider.value}px`);});
    slider.addEventListener('change',async()=>{
        try{await guardar(d,'dock_tamano',Number(slider.value));}
        catch(e){
            slider.value=d.dock_tamano;fillRange(slider);valor.textContent=formats.px(d.dock_tamano);
            bar.style.setProperty('--dock',`${d.dock_tamano}px`);toast(String(e),'❌');
        }
    });
    if(enVivo)['dock_esquiva','panel_esquiva'].forEach(k=>setupToggle(k,async v=>{await save({[k]:v});}));
    c.querySelector('[data-seg-panel]')?.addEventListener('click',async e=>{
        const btn=e.target.closest('[data-panel-tam]');if(!btn)return;
        const v=btn.dataset.panelTam;if(v===panelTam)return;
        try{
            await save({panel_tamano:v});
            panelTam=d.panel_tamano=v;
            c.querySelector('.esc').style.setProperty('--esc-alto-panel',`${altosPanel[v]}px`);
            c.querySelectorAll('[data-panel-tam]').forEach(x=>{const on=x===btn;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));});
            c.querySelectorAll('.esc-panel').forEach(p=>{p.style.height=`${altosPanel[v]}px`;p.style.setProperty('--alto',`${altosPanel[v]}px`);});
        }catch(err){toast(String(err),'❌');}
    });
    // Cada cambio guarda la lista entera y, si el compositor la rechaza, la
    // deja como estaba: el panel y esta lista no pueden discrepar. Se arrastra
    // con eventos de puntero y no con el DnD de HTML5: en WebKitGTK dentro de
    // Tauri el arrastre nativo depende del gestor de ventanas y no da posición
    // fiable mientras dura.
    const lista=c.querySelector('#pw-lista');
    const aplicarWidgets=nueva=>{
        widgetsBarra=nueva;
        // Se repinta siempre: limpia el hueco y el widget oculto del arrastre.
        lista.innerHTML=htmlWidgets();
    };
    lista?.addEventListener('click',async e=>{
        if(e.target.closest('#pw-restablecer'))aplicarWidgets([...WIDGETS_DEFECTO]);
        if(!e.target.closest('#pw-aplicar'))return;
        try{
            await save({derecha:widgetsBarra});
            widgetsGuardados=d.derecha=[...widgetsBarra];
        }catch(err){toast(String(err),'❌');}
        lista.innerHTML=htmlWidgets();
    });
    if(hayWidgets)c.querySelector('.esc').addEventListener('pointerdown',e=>{
        const chip=e.target.closest('.pw-chip');if(!chip||e.button!==0)return;
        const w=chip.dataset.w,x0=e.clientX,y0=e.clientY,rect=chip.getBoundingClientRect();
        const hueco=document.createElement('span');hueco.className='pw-hueco';
        let fantasma=null,zona=null;
        const ponerHueco=(z,x,y)=>{
            const otros=[...z.querySelectorAll('.pw-chip:not(.pw-arrastrando)')];
            const antes=otros.find(o=>{const r=o.getBoundingClientRect();return y<r.top||(y<=r.bottom&&x<r.left+r.width/2);});
            z.insertBefore(hueco,antes||z.querySelector('.pw-pista'));
        };
        const mover=ev=>{
            if(!fantasma){
                if(Math.hypot(ev.clientX-x0,ev.clientY-y0)<5)return;
                fantasma=chip.cloneNode(true);fantasma.classList.add('pw-fantasma');
                fantasma.style.width=`${rect.width}px`;
                document.body.appendChild(fantasma);
                chip.classList.add('pw-arrastrando');
            }
            fantasma.style.transform=`translate(${ev.clientX-rect.width/2}px,${ev.clientY-rect.height/2}px)`;
            const z=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.pw-zona');
            if(z!==zona){zona?.classList.remove('pw-sobre');zona=z;zona?.classList.add('pw-sobre');}
            if(z)ponerHueco(z,ev.clientX,ev.clientY);else hueco.remove();
        };
        const soltar=ev=>{
            window.removeEventListener('pointermove',mover);
            window.removeEventListener('pointerup',soltar);
            window.removeEventListener('pointercancel',soltar);
            if(!fantasma){
                // Sin arrastre es un clic: pasa el widget al otro lado, que es
                // también la vía con teclado.
                const nueva=widgetsBarra.includes(w)?widgetsBarra.filter(x=>x!==w):[...widgetsBarra,w];
                aplicarWidgets(nueva);return;
            }
            fantasma.remove();
            // Soltar fuera de las dos cajas deja el widget donde estaba.
            let nueva=widgetsBarra;
            if(ev.type==='pointerup'&&zona){
                if(zona.dataset.zona==='libres')nueva=widgetsBarra.filter(x=>x!==w);
                else{
                    const orden=[...zona.children].filter(n=>n===hueco||(n.classList.contains('pw-chip')&&!n.classList.contains('pw-arrastrando')));
                    nueva=orden.map(n=>n===hueco?w:n.dataset.w);
                }
            }
            aplicarWidgets(nueva);
        };
        window.addEventListener('pointermove',mover);
        window.addEventListener('pointerup',soltar);
        window.addEventListener('pointercancel',soltar);
    });
    const segEl=c.querySelector('[data-seg-desks]');
    segEl.addEventListener('click',async e=>{
        const btn=e.target.closest('[data-desk]');if(!btn)return;
        const v=Number(btn.dataset.desk);if(v===n)return;
        try{
            await save({escritorios:v},!enVivo);
            n=v;
            segEl.querySelectorAll('[data-desk]').forEach(x=>{const on=x===btn;x.classList.toggle('active',on);x.setAttribute('aria-pressed',String(on));});
            c.querySelectorAll('.dock-desks b').forEach((b,i)=>{b.hidden=i>=v;});
            c.querySelectorAll('.esc-escritorio').forEach((r,i)=>{r.hidden=i>=v;});
        }catch(err){toast(String(err),'❌');}
    });
    const segAperturaEl=c.querySelector('[data-seg-apertura]');
    segAperturaEl?.addEventListener('click',async e=>{
        const btn=e.target.closest('[data-apertura]');if(!btn||btn.disabled)return;
        const v=btn.dataset.apertura;if(v===apertura)return;
        const botones=[...segAperturaEl.querySelectorAll('[data-apertura]')];
        botones.forEach(b=>{b.disabled=true;});
        try{
            await save({apertura_ventanas:v});
            apertura=d.apertura_ventanas=v;
            botones.forEach(x=>{const on=x===btn;x.classList.toggle('active',on);x.setAttribute('aria-checked',String(on));});
            const descEl=c.querySelector('#esc-apertura-desc');
            if(descEl)descEl.textContent=_tr(descApertura(v));
        }catch(err){toast(String(err),'❌');}
        finally{botones.forEach(b=>{b.disabled=false;});}
    });
    // Nombres: el compositor los guarda separados por comas, así que se quitan.
    // La vista previa enseña el escritorio cuyo nombre se está editando.
    const label=c.querySelector('.dock-desk-name'),puntos=c.querySelectorAll('.dock-desks b');
    c.querySelectorAll('.esc-nombre').forEach(inp=>{
        const i=Number(inp.dataset.i);
        const enseñar=()=>{label.textContent=inp.value||`Escritorio ${i+1}`;puntos.forEach((b,k)=>b.classList.toggle('on',k===i));};
        inp.addEventListener('focus',enseñar);
        inp.addEventListener('input',enseñar);
        inp.addEventListener('change',async()=>{
            const v=inp.value.replace(/,/g,' ').trim()||`Escritorio ${i+1}`;
            const prev=names[i];
            inp.value=v;names[i]=v;
            try{await save({nombres_escritorios:names.slice(0,n)});}
            catch(err){names[i]=prev;inp.value=prev;toast(String(err),'❌');}
        });
    });
}
export async function accessibility(c){
    await page(c,'Accesibilidad',d=>{
        const grupos=[['',[
            toggle('alto_contraste','Alto contraste',d.alto_contraste),
            select('efectos','Efectos y movimiento',d.efectos,[['completos','Completos'],['reducidos','Reducidos']],'Reducidos: sin desenfoque ni animaciones, también en las apps GTK'),
            toggle('bloqueo_animaciones','Animaciones del bloqueo',d.bloqueo_animaciones),
            toggle('actividades_animaciones','Animaciones de actividades',d.actividades_animaciones),
        ]]];
        // Solo con un compositor que conoce las claves: si no, no harían nada.
        const teclado=[];
        if(d.teclas_especiales!==undefined)teclado.push(toggle('teclas_especiales','Teclas especiales',d.teclas_especiales,'Mayús, Ctrl y Alt se pulsan de una en una: una vez vale para la tecla siguiente, dos la bloquean'));
        if(d.teclas_lentas!==undefined)teclado.push(select('teclas_lentas','Teclas lentas',d.teclas_lentas,[[0,'Apagadas'],[300,'0,3 s'],[500,'0,5 s'],[1000,'1 s'],[1500,'1,5 s']]));
        if(teclado.length)grupos.push(['Teclado',teclado]);
        if(d.agitar_cursor!==undefined){
            grupos.push(['Puntero',[
                toggle('agitar_cursor','Agitar el ratón para encontrar el cursor',d.agitar_cursor??true,'Agranda el cursor brevemente al agitar el ratón o el touchpad'),
            ]]);
        }
        return grupos;
    });
}
/** Los gestos son un paquete aparte (bookos-extras): sin él, la fila lo instala
 *  y con él pasa a ser un interruptor. */
async function gestosTactiles(lista){
    let g;
    try{g=JSON.parse(await tauriInvoke('get_gestos_tactiles'));}
    catch(e){lista.innerHTML=renderInfoItem('No se pudo leer el estado de los gestos');return;}
    if(!lista.isConnected)return;
    const desc='Cambia de escritorio, vuelve atrás y abre las notificaciones deslizando desde los bordes';
    if(g.instalado){
        lista.innerHTML=renderRowItem('Navegación por gestos',desc,renderToggle('gestos-tactiles',g.activo));
        // Sin esto el interruptor cambia la explicación por «Activado».
        lista.querySelector('.ds').dataset.custom='1';
        setupToggle('gestos-tactiles',async activo=>{
            const r=JSON.parse(await tauriInvoke('set_gestos_tactiles',{enable:activo}));
            if(!r.ok)throw new Error(r.error);
        });
        return;
    }
    if(!g.instalable){
        lista.innerHTML=renderInfoItem('Navegación por gestos','No disponible: falta el repositorio de BookOS');
        return;
    }
    lista.innerHTML=renderRowItem('Navegación por gestos',desc,`<button type="button" class="btn btn-primary btn-sm">${_tr('Instalar')}</button>`);
    const boton=lista.querySelector('button');
    boton.addEventListener('click',async()=>{
        boton.disabled=true;boton.textContent=_tr('Instalando…');
        try{
            const r=JSON.parse(await tauriInvoke('install_gestos_tactiles'));
            if(r.ok){toast('Gestos táctiles instalados');await gestosTactiles(lista);return;}
            if(!r.cancelado)toast(r.error,'❌');
        }catch(e){toast(String(e),'❌');}
        boton.disabled=false;boton.textContent=_tr('Instalar');
    });
}
export async function advanced(c){
    await page(c,'Funciones avanzadas',d=>{
        const captura=[];
        if(d.captura_cursor!==undefined)captura.push(toggle('captura_cursor','Incluir el cursor en las capturas',d.captura_cursor,'Muestra el puntero al hacer una captura de pantalla'));
        if(d.captura_retardo!==undefined)captura.push(select('captura_retardo','Retardo antes de capturar',d.captura_retardo??0,[[0,'Sin retardo'],[3,'3 s'],[5,'5 s'],[10,'10 s']]));
        return [
            ['',[
                toggle('actividades','Actividades dinámicas',d.actividades),
                toggle('temporizador_siempre_visible','Temporizador siempre visible',d.temporizador_siempre_visible),
                toggle('actividades_animaciones','Animaciones',d.actividades_animaciones),
            ]],
            ...(captura.length?[['Capturas de pantalla',captura]]:[]),
        ];
    });
    // renderCard produce .detail-card: buscar «.card» no encontraba nada y esta
    // sección no llegaba a mostrarse nunca.
    const cardsList=c.querySelectorAll('.detail-card');
    const card=cardsList[cardsList.length-1]; if(!card)return;
    card.insertAdjacentHTML('afterend',renderSection('Energía y firmware')+renderCard([renderInfoItem('Comprobando capacidades…')]));
    const list=card.nextElementSibling.nextElementSibling;
    cardsList[0].insertAdjacentHTML('afterend',renderSection('Gestos táctiles')+renderCard([renderInfoItem('Cargando…')]));
    gestosTactiles(cardsList[0].nextElementSibling.nextElementSibling);
    try{
        const controls=JSON.parse(await tauriInvoke('get_firmware_power_controls'));
        list.innerHTML=controls.length?controls.map(x=>renderRowItem(x.label,'',renderToggle('fw-'+x.id,x.value))).join(''):renderInfoItem('El kernel o el firmware no exponen controles compatibles.');
        controls.forEach(x=>setupToggle('fw-'+x.id,async active=>{
            const r=await invokeWithAuth('set_firmware_power_control',{id:x.id,enabled:active},{description:'Este ajuste modifica el firmware y requiere permisos de administrador.'});
            if(!r?.ok)throw new Error(r?.error||'No se pudo aplicar el ajuste');
        }));
    }catch(e){list.innerHTML=renderInfoItem('No se pudieron leer las capacidades del firmware.');}
}

// Último HTML pintado por contenedor. StateChanged llega con cualquier cambio
// del sistema (batería, red…), no solo de audio: sin esto la página se
// repintaba entera, con esqueleto incluido, y eso era el parpadeo.
const soundHtml=new WeakMap();
/// El nombre de un dispositivo de audio tal como se reconoce.
///
/// PipeWire los llama por el chip: «Core Ultra 200V Series Processors HD Audio
/// Speaker». Todo lo que va hasta «Audio» es igual en todos los del portátil y
/// no distingue nada; lo que dice qué es, es lo de después. Los de Bluetooth o
/// USB no llevan ese prefijo y se quedan como vienen.
function nombreAudio(desc){
    const entero=String(desc).replace(/^Monitor of /,'');
    const resto=entero.replace(/^.*?\b(?:HD )?Audio(?:\s+|$)/,'');
    if(!resto)return _tr('Audio del portátil');
    const conocidos=[
        [/^Speaker$/i,'Altavoces del portátil'],
        [/^Headphones?$/i,'Auriculares'],
        [/^Stereo Microphone$/i,'Micrófono estéreo'],
        [/^Digital Microphone$/i,'Micrófono del portátil'],
        [/^Headset Microphone$/i,'Micrófono de los auriculares'],
        [/^(HDMI \/ DisplayPort \d+) Output$/i,'$1'],
    ];
    for(const [re,nombre] of conocidos)if(re.test(resto))return _tr(resto.replace(re,nombre));
    // Algo que no se conoce se deja entero: cortado, «USB Audio Device» se
    // quedaba en «Device».
    return entero;
}

/// Nombre de un perfil de tarjeta para el selector. Los de PipeWire son
/// frases largas en inglés que se cortaban justo antes del códec, que es lo
/// único que distingue a los de Bluetooth («High Fidelity Playback (A2DP Sink,
/// codec A…»). Se deja el uso («Alta fidelidad» o «Llamadas») y el códec.
function nombrePerfil(p){
    const nombre=String(p.name||''),desc=String(p.description||'');
    if(nombre==='off')return _tr('Apagado');
    const uso=/^(a2dp|bap)-sink/.test(nombre)?'Alta fidelidad'
        :/^headset-head-unit|^handsfree/.test(nombre)?'Llamadas'
        :/^HiFi\b/.test(nombre)||/^Play HiFi/i.test(desc)?'Alta fidelidad':null;
    if(!uso)return desc||nombre;
    // El códec va al final de la descripción: «…, codec AAC)». El nuestro
    // trae su propia explicación entre paréntesis y se acorta a «BASC (SSC)».
    const m=desc.match(/codec (.+)\)$/);
    if(!m)return _tr(uso);
    const codec=m[1].startsWith('BASC')?'BASC (SSC)':m[1]==='MSBC'?'mSBC':m[1].replace(/-/g,' ');
    return `${_tr(uso)} · ${codec}`;
}

/// Qué es cada dispositivo, en la columna de la derecha, como «Tipo» en macOS.
/// Bluetooth y USB se reconocen por el nombre del nodo de PipeWire; HDMI por el
/// tipo del puerto. Todo lo demás cuelga del chip del portátil.
function tipoAudio(x){
    const n=String(x.name||'');
    if(n.startsWith('bluez_'))return 'Bluetooth';
    if(/usb/i.test(n))return 'USB';
    return (x.ports||[]).find(p=>p.name===x.activePort)?.type==='HDMI'?'HDMI':_tr('Integrado');
}
/// PipeWire deja creados los nodos de las tres salidas HDMI y del micrófono de
/// los auriculares aunque no haya nada enchufado, con el puerto «not
/// available». Ofrecerlos es ofrecer un sitio por el que no va a sonar nada.
/// El que está en uso se enseña siempre, para no dejar la lista sin marca.
const conectado=(x,actual)=>x.name===actual||!(x.ports||[]).length||x.ports.some(p=>p.availability!=='not available');
const _MARCA='<svg viewBox="0 0 24 24" width="16" height="16" fill="none"><g transform="translate(-1.620 -1.620) scale(1.135)"><path d="M4.500 12.500l5 5L19.500 6.500" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
const iconoAudio=nombre=>ico(nombre,{size:20});
// La pestaña y la vista viven fuera de la función: cada StateChanged repinta
// la página y sin esto se volvería siempre a Salida, o de Avanzado a Sonido.
let pestanaSonido='salida';
let vistaSonido='inicio';

export async function sound(c,vista){
    if(vista)vistaSonido=vista;
    const titulo=vistaSonido==='avanzado'?'Avanzado':'Sonido';
    const mounted=soundHtml.has(c)&&c.querySelector('.audio-page');
    if(!mounted)c.innerHTML=renderHeader(titulo)+renderSkeleton(2);
    try{
        // El chasquido lo pone el compositor: fuera de una sesión BookOS no
        // hay a quién preguntar, y la página de sonido sigue valiendo sin él.
        const [d,escritorio]=await Promise.all([tauriInvoke('get_audio_devices').then(parseServiceResult),config().catch(()=>null)]);
        // Repintar con un menú abierto o arrastrando un deslizador lo cierra o
        // lo suelta en la cara del usuario. Solo los deslizadores: con el foco
        // en una fila de dispositivo o en la pestaña, bloquear el repintado
        // dejaba la marca en el dispositivo anterior.
        if(document.getElementById('bk-popover')||c.querySelector('.audio-page input:focus'))return;
        const out=d.output,input=d.input;
        // Mismo diseño que el brillo de Pantallas: etiqueta a la izquierda y el
        // deslizador entre un icono pequeño y uno grande. El de la izquierda
        // silencia, como el altavoz del panel; un interruptor aparte permitía
        // leer «0 %» con «Silenciar» apagado sin saber si sonaba algo.
        const control=(id,label,value,silencio,icono,iconoFin)=>`<div class="detail-item detail-item-row disp-brillo">
            <span class="dt">${_tr(label)}</span>
            <div class="disp-brillo-ctl">${silencio?`<button type="button" class="audio-silencio" data-silencio="${id}" aria-pressed="${silencio.on}" aria-label="${_tr('Silenciar')}" title="${_tr(silencio.on?'Activar sonido':'Silenciar')}">${icono}</button>`:icono}
            <input class="bk-range" type="range" min="0" max="100" value="${value||0}" data-audio="${id}" aria-label="${esc(_tr(label))}"${silencio?.on?' data-mudo':''}>${iconoFin}</div>
        </div>`;
        const lista=(list,actual,menu)=>list.map(x=>{
            const on=x.name===actual;
            return `<div class="detail-item detail-item-row nav-row audio-disp${on?' on':''}" role="radio" tabindex="0" aria-checked="${on}" data-disp="${esc(x.name)}" data-lista="${menu}">
                <span class="audio-check" aria-hidden="true">${on?_MARCA:''}</span>
                <span class="dt">${esc(nombreAudio(x.description||x.name))}</span>
                <span class="ds">${esc(tipoAudio(x))}</span>
            </div>`;
        }).join('');
        // El desplegable nativo de WebKitGTK es un menú GTK sin tema; el
        // popover de la app es el mismo que usan Pantalla y el resto.
        const menus=[];
        const selectRow=(title,sub,apply,list,current)=>{
            const label=list.find(x=>x.value===current)?.label||current||'';
            menus.push({title:_tr(title),list,current,apply});
            return renderRowItem(title,sub,`<button type="button" class="bk-select" data-menu="${menus.length-1}" title="${esc(label)}" aria-haspopup="listbox"><span>${esc(label)}</span></button>`);
        };

        // El volumen arriba y los dispositivos debajo: es lo que se toca cada
        // día, y la lista aquí son uno o dos. macOS la pone primero porque la
        // suya puede llevar diez altavoces AirPlay.
        const salida=[];
        if(!out)salida.push(renderInfoItem('Sin dispositivo de audio','No se detectó ningún altavoz o auricular'));
        else salida.push(control('output','Volumen',out.volume,{on:out.muted},
                iconoAudio(out.muted?'silencio':'altavoz'),iconoAudio('volumen')),
            lista((d.sinks||[]).filter(x=>conectado(x,d.defaultSink)),d.defaultSink,'salida'));
        // Balance y perfil se ajustan una vez y se olvidan: en la portada
        // pesaban tanto como el volumen, y el botón del perfil, con su nombre
        // largo en inglés, era lo que más llamaba la atención de la tarjeta.
        const avanzado=[];
        if(out){
            avanzado.push(`<div class="detail-item detail-item-row disp-brillo">
                <span class="dt">${_tr('Balance')}</span>
                <div class="disp-brillo-ctl"><span class="audio-lado">${_tr('I')}</span><input class="bk-range" aria-label="${_tr('Balance')}" id="audio-balance" type="range" min="-100" max="100" value="${out.balance||0}"><span class="audio-lado">${_tr('D')}</span></div>
            </div>`);
            // El perfil decide qué salidas existen (con o sin el conector de
            // auriculares, por ejemplo). Solo sale si hay entre qué elegir.
            for(const card of d.cards||[]){
                const profiles=(Array.isArray(card.profiles)?card.profiles:Object.entries(card.profiles||{}).map(([name,p])=>({name,...p})))
                    .filter(p=>p.available!=='no');
                if(profiles.length>1)avanzado.push(selectRow('Perfil de la tarjeta',esc(nombreAudio(card.properties?.['device.description']||card.name)),
                    profile=>['set_audio_profile',{card:card.name,profile}],profiles.map(p=>({value:p.name,label:nombrePerfil(p)})),card.active_profile));
            }
        }
        const entrada=[];
        // Los «Monitor of …» son lo que suena por una salida, no micrófonos.
        const microfonos=(d.sources||[]).filter(x=>!String(x.name||'').endsWith('.monitor')&&conectado(x,d.defaultSource));
        if(!input)entrada.push(renderInfoItem('Sin dispositivo de audio','No se detectó ningún micrófono'));
        else entrada.push(control('input','Volumen de entrada',input.volume,{on:input.muted},
            iconoAudio(input.muted?'mic-off':'mic'),iconoAudio('mic')),lista(microfonos,d.defaultSource,'entrada'));

        const pest=(id,label)=>`<button type="button" class="bk-seg-btn${pestanaSonido===id?' active':''}" role="tab" aria-selected="${pestanaSonido===id}" data-pestana="${id}">${_tr(label)}</button>`;
        let h=renderHeader(titulo)+'<div class="audio-page">';
        if(vistaSonido==='avanzado')h+=renderCard(avanzado.length?avanzado:[renderInfoItem('Sin dispositivo de audio','No se detectó ningún altavoz o auricular')]);
        else{
            h+=renderCard([`<div class="detail-item"><div class="bk-seg audio-pestanas" role="tablist">${pest('salida','Salida')}${pest('entrada','Entrada')}</div></div>`,
                `<div data-panel="salida"${pestanaSonido==='salida'?'':' hidden'}>${salida.join('')}</div>`,
                `<div data-panel="entrada"${pestanaSonido==='entrada'?'':' hidden'}>${entrada.join('')}</div>`]);
            // speech-dispatcher deja abierto un flujo de reposo aunque nadie hable:
            // no es una aplicación que el usuario reconozca ni quiera ajustar.
            const apps=(d.apps||[]).filter(a=>!/^speech-dispatcher/.test(a.name||''));
            if(apps.length)h+=renderSection('Aplicaciones')+renderCard(apps.map(app=>
                control(`app:${app.index}`,esc(app.name||'Aplicación'),app.volume,null,iconoAudio('altavoz'),iconoAudio('volumen'))));
            if(out&&escritorio)h+=renderSection('Efectos de sonido')+renderCard([
                toggle('audio-feedback','Sonido al cambiar el volumen',escritorio.sonido_volumen!==false,'Con las teclas de volumen'),
                ...(escritorio.sonidos_interfaz!==undefined?[toggle('audio-ui-sounds','Sonidos del sistema',escritorio.sonidos_interfaz!==false,'Al bloquear, desbloquear, hacer capturas e iniciar sesión')]:[]),
            ]);
            if(avanzado.length)h+=renderCard([renderNavRow('Avanzado','Balance y perfil de la tarjeta',{id:'audio-avanzado'})]);
        }
        h+='</div>';
        if(mounted&&soundHtml.get(c)===h)return;
        c.innerHTML=h;
        soundHtml.set(c,h);
        // Sin repintar aquí: el servicio emite StateChanged tras aplicar el
        // cambio y renderSonido ya escucha esa señal. Repintar también desde
        // aquí pedía los dispositivos dos veces por cada gesto.
        const action=async(el,cmd,args)=>{try{parseServiceResult(await tauriInvoke(cmd,args));}catch(e){toast(String(e),'❌');await sound(c);}};
        c.querySelectorAll('[data-pestana]').forEach(b=>b.addEventListener('click',()=>{
            pestanaSonido=b.dataset.pestana;
            c.querySelectorAll('[data-pestana]').forEach(x=>{const on=x===b;x.classList.toggle('active',on);x.setAttribute('aria-selected',String(on));});
            c.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==pestanaSonido;});
        }));
        c.querySelectorAll('.bk-range').forEach(fillRange);
        c.querySelector('#audio-balance')?.addEventListener('input',e=>fillRange(e.target));
        c.querySelector('#audio-balance')?.addEventListener('change',e=>action(e.target,'set_balance',{balance:Number(e.target.value)}));
        c.querySelectorAll('[data-audio]').forEach(el=>{
            el.addEventListener('input',()=>fillRange(el));
            el.addEventListener('change',()=>{
                const id=el.dataset.audio,value=Number(el.value);
                // Soltar el deslizador devuelve el foco: si no, el guardia de
                // arriba se saltaría todos los repintados siguientes.
                el.blur();
                return id.startsWith('app:')?action(el,'set_app_volume',{index:Number(id.slice(4)),volume:value}):action(el,'system_set_volume',{input:id==='input',value});
            });
        });
        c.querySelectorAll('[data-silencio]').forEach(b=>b.addEventListener('click',()=>{
            const muted=b.getAttribute('aria-pressed')!=='true';
            b.setAttribute('aria-pressed',String(muted));
            return b.dataset.silencio==='input'?action(b,'set_mic_muted',{muted}):action(b,'system_set_mute',{input:false,muted});
        }));
        c.querySelectorAll('[data-disp]').forEach(r=>r.addEventListener('click',()=>{
            if(r.classList.contains('on'))return;
            // La marca se mueve ya: el StateChanged que la confirma tarda lo
            // que tarde WirePlumber, y mientras la fila pulsada parecía muerta.
            r.parentElement.querySelectorAll('.audio-disp').forEach(x=>{const on=x===r;x.classList.toggle('on',on);x.setAttribute('aria-checked',String(on));x.querySelector('.audio-check').innerHTML=on?_MARCA:'';});
            const name=r.dataset.disp;
            return r.dataset.lista==='salida'?action(r,'set_default_sink',{name}):action(r,'set_default_source',{name});
        }));
        c.querySelectorAll('[data-menu]').forEach(el=>el.addEventListener('click',()=>{
            const menu=menus[el.dataset.menu];
            popoverSelect(el.closest('.detail-item'),{
                title:menu.title,
                options:menu.list.map(x=>({val:x.value,label:esc(x.label)})),
                current:menu.current,
                onSelect:value=>{
                    const label=menu.list.find(x=>x.value===value)?.label||value;
                    el.querySelector('span').textContent=label;el.title=label;
                    return action(el,...menu.apply(value));
                },
            });
        }));
        c.querySelector('#audio-avanzado')?.addEventListener('click',()=>{
            window.pushSubNav?.(()=>sound(c,'inicio'));
            sound(c,'avanzado');
        });
        // setupToggle ya revierte el interruptor y avisa si esto lanza.
        setupToggle('audio-feedback',active=>tauriInvoke('bookos_apply_config',{config:{sonido_volumen:active}}));
        setupToggle('audio-ui-sounds',active=>tauriInvoke('bookos_apply_config',{config:{sonidos_interfaz:active}}));
    }catch(e){soundHtml.delete(c);c.innerHTML=renderHeader(titulo)+renderServiceError(e,'audio');}
}
export async function security(c){
    c.innerHTML=renderHeader('Seguridad y privacidad')+renderSkeleton(2);
    try{
        const [fw,cam,mic]=await Promise.all(['get_firewall_status','get_camera_enabled','get_mic_muted'].map(cmd=>tauriInvoke(cmd).then(JSON.parse)));
        c.innerHTML=renderHeader('Seguridad y privacidad')+renderCard([
            toggle('native-fw','Cortafuegos',fw.active),toggle('native-camera','Cámara',cam.enabled),toggle('native-mic','Micrófono',!mic.muted),
            renderNavRow('Bloqueo y suspensión','',{id:'native-lock'})]);
        setupToggle('native-fw',async enable=>{if(!await promptSudo(enable?'activar el cortafuegos':'desactivar el cortafuegos','ufw',[enable?'enable':'disable']))throw new Error('No se pudo cambiar el cortafuegos');});
        setupToggle('native-camera',enabled=>tauriInvoke('set_camera_enabled',{enabled}));
        setupToggle('native-mic',enabled=>tauriInvoke('set_mic_muted',{muted:!enabled}));
        c.querySelector('#native-lock')?.addEventListener('click',()=>{window.pushSubNav?.(()=>security(c));lockscreen(c);});
    }catch(e){c.innerHTML=renderHeader('Seguridad y privacidad')+renderInfoItem('No se pudo leer el estado',esc(String(e)));}
}
