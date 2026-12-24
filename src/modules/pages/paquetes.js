// Actualizar paquetes: qué se va a instalar, agrupado como lo entiende quien
// mira y no como lo reparte dnf (kf5-sonnet son cuatro paquetes de una pieza).
import {tauriInvoke,appIconUrl,esc,toast,renderHeader,renderSection,renderCard,renderSkeleton,renderEmptyState,chevron,_tr} from './_common.js';
import {ico} from './iconos.js';
import {bytes} from './mantenimiento.js';

// Una actualización atrasada pasa de 500 paquetes: el resto, tras un botón.
const GRUPOS_VISIBLES=12;

/// «1:5.116.0-7.fc44» → «5.116.0». Si solo cambia la revisión se enseña
/// también, porque si no se leería «5.116.0 → 5.116.0».
function versiones(p){
    const limpia=v=>String(v||'').replace(/^\d+:/,'').replace(/\.fc\d+/,'');
    const corta=v=>v.replace(/-[^-]*$/,'');
    const viejo=limpia(p.old),nuevo=limpia(p.new);
    if(!viejo||!nuevo)return nuevo||viejo;
    return corta(viejo)===corta(nuevo)?`${viejo} → ${nuevo}`:`${corta(viejo)} → ${corta(nuevo)}`;
}
const suma=ps=>ps.reduce((s,p)=>s+(p.bytes||0),0);

/// «12,3 MB» de Flatpak, que lo da ya escrito y no en bytes.
function bytesFlatpak(texto){
    const m=/([\d.,]+)\s*(kB|MB|GB)/i.exec(texto||'');
    return m?parseFloat(m[1].replace(',','.'))*{kb:1e3,mb:1e6,gb:1e9}[m[2].toLowerCase()]:0;
}

/// Paquetes del mismo origen en una fila. La aplicación da nombre e icono al
/// grupo; si el origen trae varias, cada una va por su cuenta.
export function agrupar(paquetes){
    const origenes=new Map();
    for(const p of paquetes){
        const clave=p.origen||p.name;
        if(!origenes.has(clave))origenes.set(clave,[]);
        origenes.get(clave).push(p);
    }
    const apps=[],sistema=[];
    const grupo=(titulo,ps,principal,app)=>({titulo,paquetes:ps,resumen:principal.resumen,version:versiones(principal),bytes:suma(ps),app});
    for(const [clave,ps] of origenes){
        const conApp=ps.filter(p=>p.app);
        if(conApp.length===1){apps.push(grupo(conApp[0].app.nombre,ps,conApp[0],conApp[0].app));continue;}
        conApp.forEach(p=>apps.push(grupo(p.app.nombre,[p],p,p.app)));
        const resto=ps.filter(p=>!p.app);
        if(resto.length)sistema.push(grupo(resto.length>1?clave:resto[0].name,resto,resto.find(p=>p.name===clave)||resto[0],null));
    }
    const porTitulo=(a,b)=>a.titulo.localeCompare(b.titulo,undefined,{numeric:true});
    return {apps:apps.sort(porTitulo),sistema:sistema.sort(porTitulo)};
}

function filaHtml(g){
    const icono=g.app?appIconUrl(g.app.id,g.app.icono):'';
    const varios=g.paquetes.length>1;
    const sub=g.app?g.version:[varios?`${g.paquetes.length} ${_tr('paquetes')}`:'',g.resumen||g.version].filter(Boolean).join(' · ');
    const repos=[...new Set(g.paquetes.map(p=>p.repo).filter(Boolean))].join(', ');
    return `<details class="pq-fila detail-item">
        <summary>
            ${g.app?`<span class="pq-icono">${icono?`<img src="${esc(icono)}" alt="">`:ico('archive',{size:22})}</span>`:''}
            <span class="detail-texts"><span class="dt mt-corta">${esc(g.titulo)}</span>${sub?`<span class="ds mt-corta">${esc(sub)}</span>`:''}</span>
            <span class="mt-fila-der">${g.bytes?`<span class="mt-tam">${bytes(g.bytes)}</span>`:''}${chevron()}</span>
        </summary>
        <dl class="pq-detalle">
            ${g.paquetes.map(p=>`<div><dt>${esc(p.name)}</dt><dd>${esc(versiones(p))}</dd></div>`).join('')}
            ${repos?`<div class="pq-repo"><dt>${_tr('Fuente')}</dt><dd>${esc(repos)}</dd></div>`:''}
        </dl>
    </details>`;
}

/// `acciones`: lo que vive en pages.js (contraseña, instalar al reiniciar y
/// volver a la página de actualizaciones), que aquí no se puede importar sin ciclo.
export async function renderPaquetes(c,{sys,flat,aur},acciones){
    const total=sys.count+flat.count+aur.count;
    const cabecera=renderHeader('Actualizar paquetes');
    if(!total){c.innerHTML=cabecera+renderEmptyState(ico('correcto',{size:34}),'Sin paquetes pendientes');return;}
    const dnf=/^dnf/.test(sys.manager||'');
    const hero=texto=>`<section class="mt-hero pq-hero">
        <div class="mt-estado">${total} ${_tr(total===1?'actualización':'actualizaciones')}</div>
        <p class="mt-estado-texto" id="pq-resumen">${texto}</p>
        <button type="button" class="mt-cta" id="pq-todo">${_tr('Actualizar todo')}</button>
        ${dnf&&sys.count?`<button type="button" class="mt-enlace" id="pq-reiniciar">${_tr('Instalar al reiniciar')}</button>`:''}
    </section>`;
    c.innerHTML=cabecera+hero(_tr('Calculando el tamaño de la descarga…'))+`<div id="pq-lista">${renderSkeleton(4)}</div>`;

    c.querySelector('#pq-reiniciar')?.addEventListener('click',()=>acciones.alReiniciar());
    c.querySelector('#pq-todo').addEventListener('click',async()=>{
        // Lo de dnf y paru pide contraseña; cancelarla cancela todo, también
        // Flatpak: el botón promete «todo» y a medias confundiría.
        if(sys.count||aur.count){
            if(!await acciones.actualizarSistema())return;
        }
        if(flat.count){
            tauriInvoke('run_flatpak_update').then(JSON.parse)
                .then(r=>{if(!r.ok)throw new Error(r.error);toast('Flatpak actualizado','✅');})
                .catch(e=>{console.error('[flatpak]',e);toast('No se pudo actualizar Flatpak','❌');});
            if(!sys.count&&!aur.count)toast('Actualizando Flatpak...','⬇');
        }
        acciones.volver();
    });

    const lista=c.querySelector('#pq-lista'),resumen=c.querySelector('#pq-resumen');
    let detalle={};
    if(dnf&&sys.count){
        // Sin detalle la lista sigue valiendo: nombres y versión nueva.
        try{detalle=JSON.parse(await tauriInvoke('detalle_actualizaciones',{nombres:sys.packages.map(p=>p.name)}));}
        catch(e){console.error('[paquetes] sin detalle',e);}
    }
    // Se navegó a otra página mientras dnf respondía.
    if(!lista.isConnected)return;
    const {apps,sistema}=agrupar([
        ...sys.packages.map(p=>({...p,...detalle[p.name]})),
        ...aur.packages.map(p=>({...p,repo:'AUR'})),
    ]);
    const deFlatpak=flat.packages.map(p=>({titulo:p.title||p.name,version:p.version,bytes:bytesFlatpak(p.size),
        app:{id:p.name,icono:p.icon},paquetes:[{name:p.name,new:p.version,repo:'Flatpak'}]}));
    const todasApps=[...apps,...deFlatpak];

    const descarga=suma([...todasApps,...sistema]);
    const kernel=sys.packages.some(p=>/^kernel(-core)?$/.test(p.name));
    resumen.textContent=[
        descarga?`${bytes(descarga)} ${_tr('por descargar')}`:'',
        kernel?_tr('Incluye un kernel nuevo: tendrás que reiniciar'):'',
    ].filter(Boolean).join(' · ')||_tr('Todo listo para instalar');

    const pintar=todo=>{
        const visibles=todo?sistema:sistema.slice(0,GRUPOS_VISIBLES);
        const faltan=sistema.length-visibles.length;
        lista.innerHTML=(todasApps.length?renderSection('Aplicaciones')+renderCard(todasApps.map(filaHtml)):'')
            +(sistema.length?renderSection('Sistema')+renderCard([...visibles.map(filaHtml),
                faltan?`<button type="button" class="mt-ver-mas" id="pq-mas">${_tr('Ver todo')} (${sistema.length})</button>`:'']):'');
        lista.querySelector('#pq-mas')?.addEventListener('click',()=>pintar(true));
    };
    pintar(false);
}
