import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const VOID_TAGS=new Set(['img','input','br','hr','meta','link','path','circle','rect','line','polyline','polygon']);
const decodeHtml=s=>String(s)
    .replaceAll('&quot;','"')
    .replaceAll('&#39;',"'")
    .replaceAll('&lt;','<')
    .replaceAll('&gt;','>')
    .replaceAll('&amp;','&');

function parseAttrs(raw){
    const attrs={};
    const re=/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let m;
    while((m=re.exec(raw))){
        attrs[m[1].toLowerCase()]=m[2]??m[3]??m[4]??'';
    }
    return attrs;
}

class MiniEl{
    constructor(tag,attrs={},parent=null){
        this.tagName=tag.toUpperCase();
        this.nodeType=1;
        this.parentNode=parent;
        this.parentElement=parent;
        this.children=[];
        this.attrs={};
        this.dataset={};
        this.listeners=new Map();
        this.style={setProperty(){},removeProperty(){}};
        this._text='';
        this.disabled=false;
        this.hidden=false;
        this.value='';
        for(const [k,v] of Object.entries(attrs))this.setAttribute(k,v);
    }
    get isConnected(){return true;}
    get id(){return this.attrs.id||'';}
    set id(v){this.attrs.id=String(v);}
    get type(){return this.attrs.type||'';}
    get min(){return this.attrs.min??'0';}
    get max(){return this.attrs.max??'100';}
    get className(){return this.attrs.class||'';}
    set className(v){this.attrs.class=String(v);}
    get classList(){
        const self=this;
        const set=()=>new Set((self.attrs.class||'').trim().split(/\s+/).filter(Boolean));
        const save=s=>{self.attrs.class=[...s].join(' ');};
        return {
            contains:c=>set().has(c),
            add:(...cs)=>{const s=set();cs.forEach(c=>s.add(c));save(s);},
            remove:(...cs)=>{const s=set();cs.forEach(c=>s.delete(c));save(s);},
            toggle:(c,force)=>{
                const s=set();
                const on=force!==undefined?Boolean(force):!s.has(c);
                if(on)s.add(c);else s.delete(c);
                save(s);
                return on;
            },
        };
    }
    get textContent(){
        return this._text+this.children.map(ch=>ch.textContent).join('');
    }
    set textContent(v){
        this._text=String(v??'');
        this.children=[];
        this._rawHtml=undefined;
    }
    set innerHTML(html){
        this.children=[];
        this._text='';
        parseFragment(String(html||''),this);
    }
    get innerHTML(){
        if(this._rawHtml!==undefined)return this._rawHtml;
        return this._text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    }
    setAttribute(k,v){
        const kl=k.toLowerCase();
        const val=decodeHtml(v);
        this.attrs[kl]=val;
        if(kl==='disabled')this.disabled=true;
        if(kl==='hidden')this.hidden=true;
        if(kl==='value')this.value=val;
        if(kl.startsWith('data-')){
            const dk=kl.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
            this.dataset[dk]=val;
        }
    }
    getAttribute(k){return this.attrs[k.toLowerCase()]??null;}
    removeAttribute(k){
        const kl=k.toLowerCase();
        delete this.attrs[kl];
        if(kl==='disabled')this.disabled=false;
        if(kl==='hidden')this.hidden=false;
    }
    append(...nodes){
        for(const n of nodes){
            if(typeof n==='string'){this._text+=n;continue;}
            n.parentNode=this;n.parentElement=this;
            this.children.push(n);
        }
    }
    appendChild(n){this.append(n);return n;}
    insertAdjacentHTML(pos,html){
        if(pos==='beforebegin'&&this.parentElement){
            const holder=new MiniEl('div');
            parseFragment(html,holder);
            const idx=this.parentElement.children.indexOf(this);
            for(const ch of holder.children){ch.parentNode=this.parentElement;ch.parentElement=this.parentElement;}
            this.parentElement.children.splice(idx,0,...holder.children);
        }else if(pos==='afterend'&&this.parentElement){
            const holder=new MiniEl('div');
            parseFragment(html,holder);
            const idx=this.parentElement.children.indexOf(this);
            for(const ch of holder.children){ch.parentNode=this.parentElement;ch.parentElement=this.parentElement;}
            this.parentElement.children.splice(idx+1,0,...holder.children);
        }
    }
    remove(){
        if(!this.parentElement)return;
        const i=this.parentElement.children.indexOf(this);
        if(i>=0)this.parentElement.children.splice(i,1);
    }
    focus(){}
    blur(){}
    addEventListener(ev,fn){
        if(!this.listeners.has(ev))this.listeners.set(ev,[]);
        this.listeners.get(ev).push(fn);
    }
    removeEventListener(ev,fn){
        const arr=this.listeners.get(ev);
        if(!arr)return;
        const i=arr.indexOf(fn);
        if(i>=0)arr.splice(i,1);
    }
    async dispatchEvent(ev){
        ev.currentTarget=this;
        if(!ev.target)ev.target=this;
        for(const fn of [...(this.listeners.get(ev.type)||[])]){
            await fn.call(this,ev);
        }
        if(ev.bubbles!==false&&!ev.propagationStopped&&this.parentElement){
            await this.parentElement.dispatchEvent(ev);
        }
    }
    click(){
        if(this.disabled)return Promise.resolve();
        return this.dispatchEvent({type:'click',target:this,bubbles:true,preventDefault(){},stopPropagation(){this.propagationStopped=true;}});
    }
    matches(sel){
        return sel.split(',').some(part=>matchSimple(this,part.trim()));
    }
    closest(sel){
        let cur=this;
        while(cur){
            if(cur.matches(sel))return cur;
            cur=cur.parentElement;
        }
        return null;
    }
    querySelectorAll(sel){
        const res=[];
        const walk=node=>{
            for(const ch of node.children){
                if(ch.matches(sel))res.push(ch);
                walk(ch);
            }
        };
        walk(this);
        return res;
    }
    querySelector(sel){return this.querySelectorAll(sel)[0]||null;}
}

function matchSimple(el,sel){
    if(!sel)return false;
    // Strip descendant combinators only if needed; support compound selectors like .a.b[data-x="y"]:not(...)
    if(sel.includes(' ')){
        const parts=sel.trim().split(/\s+/);
        if(!matchAtom(el,parts.at(-1)))return false;
        let cur=el.parentElement;
        for(let i=parts.length-2;i>=0;i--){
            while(cur&&!matchAtom(cur,parts[i]))cur=cur.parentElement;
            if(!cur)return false;
            cur=cur.parentElement;
        }
        return true;
    }
    return matchAtom(el,sel);
}

function matchAtom(el,atom){
    let s=atom;
    // Handle :not(...)
    const nots=[];
    s=s.replace(/:not\(([^)]+)\)/g,(_,inner)=>{nots.push(inner);return '';});
    for(const n of nots){if(matchAtom(el,n))return false;}
    const tagM=s.match(/^[a-zA-Z0-9_-]+/);
    if(tagM&&el.tagName!==tagM[0].toUpperCase())return false;
    for(const m of s.matchAll(/#([a-zA-Z0-9_-]+)/g)){if(el.id!==m[1])return false;}
    for(const m of s.matchAll(/\.([a-zA-Z0-9_-]+)/g)){if(!el.classList.contains(m[1]))return false;}
    for(const m of s.matchAll(/\[([^\]=]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g)){
        const k=m[1].toLowerCase();
        if(!(k in el.attrs))return false;
        const expected=m[2]??m[3]??m[4];
        if(expected!==undefined&&el.attrs[k]!==expected)return false;
    }
    return true;
}

function parseFragment(html,root){
    root._rawHtml=html;
    const stack=[root];
    const re=/<!--[\s\S]*?-->|<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)((?:\s+[^\s=/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;
    let last=0,m;
    while((m=re.exec(html))){
        if(m.index>last){
            const txt=decodeHtml(html.slice(last,m.index));
            if(txt)stack.at(-1)._text+=txt;
        }
        last=re.lastIndex;
        if(m[0].startsWith('<!--'))continue;
        if(m[1]){
            const close=m[1].toUpperCase();
            for(let i=stack.length-1;i>=1;i--){
                if(stack[i].tagName===close){stack.length=i;break;}
            }
            continue;
        }
        const tag=m[2].toLowerCase();
        const attrs=parseAttrs(m[3]||'');
        const parent=stack.at(-1);
        const el=new MiniEl(tag,attrs,parent);
        parent.children.push(el);
        if(!m[4]&&!VOID_TAGS.has(tag))stack.push(el);
    }
    if(last<html.length){
        const txt=decodeHtml(html.slice(last));
        if(txt)stack.at(-1)._text+=txt;
    }
}

const stripModuleSyntax=s=>s
    .replace(/^import[\s\S]*?from\s*['"][^'"]+['"];?\r?\n?/gm,'')
    .replace(/^export\s*(?:\*|\{[^}]*\})(?:\s*from\s*['"][^'"]+['"])?;?\r?\n?/gm,'')
    .replace(/^export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b)/gm,'');

const _i18nSrc=stripModuleSyntax(await readFile(new URL('../src/modules/i18n.js',import.meta.url),'utf8'));
const _commonSrc=stripModuleSyntax(await readFile(new URL('../src/modules/pages/_common.js',import.meta.url),'utf8'));
const _desktopSrc=`var desktop = (() => {\n${stripModuleSyntax(await readFile(new URL('../src/modules/pages/desktop.js',import.meta.url),'utf8'))}\nreturn {home,input,accessibility,notifications,sound,appearance,nightLight,screensaver,lockscreen,keyboard,security,advanced};\n})();`;
const _pagesSrc=stripModuleSyntax(await readFile(new URL('../src/modules/pages.js',import.meta.url),'utf8'));

function createHarness(invokeHandler,{lang='es'}={}){
    const toasts=[];
    const root=new MiniEl('div',{id:'app'});
    const body=new MiniEl('body');
    body.append(root);
    const doc={
        body,
        hidden:false,
        readyState:'complete',
        documentElement:{lang},
        createElement:tag=>new MiniEl(tag),
        getElementById:id=>root.querySelector(`#${id}`)||body.querySelector(`#${id}`),
        querySelector:sel=>root.querySelector(sel)||body.querySelector(sel),
        querySelectorAll:sel=>{
            const a=root.querySelectorAll(sel),b=body.querySelectorAll(sel);
            return [...new Set([...a,...b])];
        },
        addEventListener(){},
        removeEventListener(){},
        createTreeWalker:()=>({nextNode:()=>null}),
    };
    const popovers=[];
    const ctx=vm.createContext({
        console,
        Map,Set,Array,Object,Number,String,Boolean,Math,JSON,Promise,Date,RegExp,Error,
        setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,
        requestAnimationFrame:fn=>fn(),
        navigator:{language:lang==='en'?'en-US':'es-ES'},
        localStorage:{getItem:k=>k==='bookos_lang'?lang:null,setItem(){},removeItem(){}},
        document:doc,
        window:{_pageCleanups:[],addEventListener(){},removeEventListener(){},pushSubNav(){}},
        getAssetUrl:p=>p,
        elegirRuta:async()=>null,
        HUELLA_TOKEN:'huella',
        tauriInvoke:invokeHandler,
        toast:(msg,icon='✓')=>{toasts.push({msg,icon});},
        ico:(n)=>`<i data-ico="${n}"></i>`,
        installPaletteCss(){},previewPaletteCss(){},paletteToCss:()=>'',syncPalette(){},
        setupWallpaperPreviews(){},
        popoverSelect:(anchor,{options,current,onSelect,title})=>{
            popovers.push({anchor,options,current,onSelect,title});
        },
    });
    vm.runInContext(_i18nSrc+'\n'+_commonSrc,ctx);
    ctx.toast=(msg,icon='✓')=>{toasts.push({msg:ctx._toastTr(msg),raw:msg,icon});};
    ctx.popoverSelect=(anchor,{options,current,onSelect,title})=>{
        popovers.push({anchor,options,current,onSelect,title});
    };
    vm.runInContext(_desktopSrc+'\n'+_pagesSrc,ctx);
    return {ctx,root,toasts,popovers};
}

test('Pantallas VRR: filtrado por EDID, visibilidad por capacidad y envío de clave única',async()=>{
    const calls=[];
    const {ctx,root,popovers}=createHarness(async(cmd,args)=>{
        calls.push({cmd,args});
        if(cmd==='bookos_get_outputs')return JSON.stringify([{
            id:'eDP-1',conector:'EmbeddedDisplayPort-1',fabricante:'SDC',modelo:'4189',serie:'',
            mm_ancho:300,mm_alto:190,activa:true,integrada:true,nombre:'Pantalla integrada',detalle:'eDP-1',
            modos:[{ancho:2880,alto:1800,refresco_mhz:120000,preferido:true,actual:true}],
            escala:2,escalas:[1,1.5,2],x:0,y:0,transformacion:'normal',
            vrr_capaz:true,vrr:true,principal:true,logico_ancho:1440,logico_alto:900,
        }]);
        if(cmd==='bookos_get_capabilities')return JSON.stringify({vrr_frame_limit:true,vrr_min_hz:48,vrr_max_hz:120});
        if(cmd==='get_brightness')return JSON.stringify({ok:true,brightness:70});
        if(cmd==='bookos_get_config')return JSON.stringify({vrr_refresco_max:0});
        if(cmd==='get_current_wallpaper')return JSON.stringify({path:''});
        if(cmd==='bookos_apply_config')return JSON.stringify({ok:true});
        return '{}';
    });

    // Helper unit checks for EDID bounds
    assert.deepEqual(
        JSON.parse(JSON.stringify(ctx._bkVrrOpciones({vrr_frame_limit:true,vrr_min_hz:48,vrr_max_hz:120},{modos:[]},0))),
        [
            {val:'0',label:'Sin límite'},
            {val:'48',label:'48 Hz'},
            {val:'60',label:'60 Hz'},
            {val:'90',label:'90 Hz'},
            {val:'120',label:'120 Hz'},
        ]
    );
    assert.deepEqual(
        JSON.parse(JSON.stringify(ctx._bkVrrOpciones({vrr_frame_limit:true,vrr_min_hz:40,vrr_max_hz:144},{modos:[]},75))).map(o=>o.val),
        ['0','40','48','60','75','90','120','144']
    );

    await ctx.renderPantallasBookOS(root,'avanzado');
    const vrrBtn=root.querySelector('#bk-vrr-max');
    assert.ok(vrrBtn,'Debe mostrarse la fila de límite de refresco VRR');
    await vrrBtn.click();
    assert.equal(popovers.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(popovers[0].options.map(o=>o.label))),['Sin límite','48 Hz','60 Hz','90 Hz','120 Hz']);
    await popovers[0].onSelect('60');
    const applyCalls=calls.filter(c=>c.cmd==='bookos_apply_config');
    assert.equal(applyCalls.length,1);
    assert.deepEqual(JSON.parse(JSON.stringify(applyCalls[0].args)),{config:{vrr_refresco_max:60}});

    // When vrr_frame_limit is false, row must NOT be rendered
    const {ctx:ctx2,root:root2}=createHarness(async cmd=>{
        if(cmd==='bookos_get_outputs')return JSON.stringify([{
            id:'eDP-1',conector:'EmbeddedDisplayPort-1',fabricante:'SDC',modelo:'4189',serie:'',
            mm_ancho:300,mm_alto:190,activa:true,integrada:true,nombre:'Pantalla integrada',detalle:'eDP-1',
            modos:[{ancho:2880,alto:1800,refresco_mhz:120000,preferido:true,actual:true}],
            escala:2,escalas:[1,2],x:0,y:0,transformacion:'normal',
            vrr_capaz:true,vrr:false,principal:true,logico_ancho:1440,logico_alto:900,
        }]);
        if(cmd==='bookos_get_capabilities')return JSON.stringify({vrr_frame_limit:false});
        if(cmd==='get_brightness')return JSON.stringify({ok:true,brightness:70});
        if(cmd==='bookos_get_config')return JSON.stringify({vrr_refresco_max:0});
        if(cmd==='get_current_wallpaper')return JSON.stringify({path:''});
        return '{}';
    });
    await ctx2.renderPantallasBookOS(root2,'avanzado');
    assert.equal(root2.querySelector('#bk-vrr-max'),null);
});

test('Escritorio: apertura_ventanas y número de escritorios independientes, con rollback ante error',async()=>{
    const calls=[];
    let failNext=false;
    const {ctx,root,toasts}=createHarness(async(cmd,args)=>{
        calls.push({cmd,args});
        if(cmd==='bookos_get_config')return JSON.stringify({
            dock:[],escritorios:3,nombres_escritorios:['Uno','Dos','Tres'],
            dock_tamano:50,panel_tamano:'mediano',dock_esquiva:true,panel_esquiva:false,
            derecha:['reloj'],widgets_disponibles:['reloj'],
            apertura_ventanas:'maximizada',tema_efectivo:'claro',acento:'azul',efectos:'completos',
        });
        if(cmd==='get_current_wallpaper')return JSON.stringify({path:''});
        if(cmd==='resolver_iconos')return '[]';
        if(cmd==='bookos_apply_config'){
            if(failNext)throw new Error('valor inválido');
            return JSON.stringify({ok:true});
        }
        return '{}';
    });

    await ctx.desktop.home(root);
    const maxBtn=root.querySelector('[data-apertura="maximizada"]');
    const fullBtn=root.querySelector('[data-apertura="pantalla_completa"]');
    const desk2=root.querySelector('[data-desk="2"]');
    assert.ok(maxBtn&&fullBtn&&desk2);
    assert.equal(maxBtn.classList.contains('active'),true);
    assert.equal(fullBtn.classList.contains('active'),false);

    await fullBtn.click();
    assert.equal(fullBtn.classList.contains('active'),true);
    assert.equal(maxBtn.classList.contains('active'),false);
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).args)),{config:{apertura_ventanas:'pantalla_completa'}});

    // Desktop selector still works independently
    await desk2.click();
    assert.equal(desk2.classList.contains('active'),true);
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).args)),{config:{escritorios:2}});

    // Compositor rejection keeps current active state
    failNext=true;
    const normBtn=root.querySelector('[data-apertura="normal"]');
    await normBtn.click();
    assert.equal(fullBtn.classList.contains('active'),true);
    assert.equal(normBtn.classList.contains('active'),false);
    assert.ok(toasts.some(t=>/valor inválido/.test(t.raw)));
});

test('Apariencia aplica el material del sistema a la vista previa al confirmarlo',async()=>{
    let material='opaco';
    let confirmar;
    let rechazar=false;
    const {ctx,root,toasts}=createHarness(async(cmd,args)=>{
        if(cmd==='bookos_get_config')return JSON.stringify({
            escritorios:1,dock_tamano:50,panel_tamano:'mediano',tema:'claro',tema_efectivo:'claro',
            efectos:'completos',superficies:material,derecha:['reloj'],widgets_disponibles:['reloj'],
        });
        if(cmd==='get_current_wallpaper')return JSON.stringify({path:''});
        if(cmd==='resolver_iconos')return '[]';
        if(cmd==='bookos_apply_config'){
            if(args.config.tema){
                assert.deepEqual(Object.keys(args.config),['tema']);
                assert.equal(args.config.tema,'oscuro');
                return '{}';
            }
            assert.deepEqual(Object.keys(args.config),['superficies']);
            if(rechazar)throw new Error('no se pudo guardar el material');
            await new Promise(resolver=>{confirmar=resolver;});
            material=args.config.superficies;
        }
        return '{}';
    });
    await ctx.desktop.appearance(root);
    const cristal=root.querySelector('[data-material="cristal"]');
    const opaco=root.querySelector('[data-material="opaco"]');
    const vistas=root.querySelectorAll('[data-vista-material]');
    assert.equal(vistas.length,1);
    assert.ok(root.textContent.includes('La sesión de BookOS debe actualizarse'));
    assert.equal(opaco.getAttribute('aria-pressed'),'true');
    assert.ok(vistas.every(v=>v.classList.contains('solido')));

    const guardado=cristal.click();
    await Promise.resolve();
    assert.ok(opaco.disabled&&cristal.disabled);
    assert.ok(vistas.every(v=>v.classList.contains('solido')));
    confirmar();
    await guardado;
    assert.equal(material,'cristal');
    assert.ok(root.querySelector('#ap-cristal-transparencia').disabled);
    assert.equal(cristal.getAttribute('aria-pressed'),'true');
    assert.ok(vistas.every(v=>v.classList.contains('cristal')));

    await root.querySelector('[data-tema="oscuro"]').click();
    assert.ok(vistas[0].classList.contains('oscuro'));
    assert.ok(vistas[0].classList.contains('cristal'));

    rechazar=true;
    await opaco.click();
    assert.equal(cristal.getAttribute('aria-pressed'),'true');
    assert.ok(vistas.every(v=>v.classList.contains('cristal')));
    assert.ok(toasts.some(t=>t.raw.includes('no se pudo guardar el material')));

    rechazar=false;
    const vuelta=opaco.click();
    await Promise.resolve();
    confirmar();
    await vuelta;
    assert.equal(material,'opaco');
    assert.equal(opaco.getAttribute('aria-pressed'),'true');
    assert.ok(vistas.every(v=>v.classList.contains('solido')));
});

test('Apariencia previsualiza la transparencia y confirma el cambio al soltar',async()=>{
    const guardados=[];
    let rechazar=false;
    const {ctx,root}=createHarness(async(cmd,args)=>{
        if(cmd==='bookos_get_config')return JSON.stringify({
            tema:'claro',tema_efectivo:'claro',efectos:'completos',superficies:'cristal',
            cristal_transparencia:50,
        });
        if(cmd==='get_current_wallpaper')return JSON.stringify({path:''});
        if(cmd==='bookos_apply_config'){
            if(rechazar)throw new Error('no se pudo guardar la transparencia');
            guardados.push(args.config.cristal_transparencia);
        }
        return '{}';
    });
    await ctx.desktop.appearance(root);
    const control=root.querySelector('#ap-cristal-transparencia');
    const lectura=root.querySelector('#ap-valor-transparencia');
    const vista=root.querySelector('[data-vista-material]');
    let alfa;
    vista.style.setProperty=(clave,valor)=>{if(clave==='--material-barra')alfa=valor;};
    assert.equal(lectura.value,'50 %');
    await control.dispatchEvent({type:'input'});
    const alfaInicial=alfa;
    control.value='85';
    await control.dispatchEvent({type:'input'});
    assert.equal(lectura.value,'85 %');
    assert.ok(alfa<alfaInicial);
    assert.deepEqual(guardados,[]);
    await control.dispatchEvent({type:'change'});
    assert.deepEqual(guardados,[85]);
    rechazar=true;
    control.value='10';
    await control.dispatchEvent({type:'input'});
    await control.dispatchEvent({type:'change'});
    assert.equal(Number(control.value),85);
    assert.equal(lectura.value,'85 %');
    rechazar=false;
    await root.querySelector('[data-material="opaco"]').click();
    assert.ok(control.disabled);
});

test('Batería: modo de bajo consumo unificado lee estado inicial y envía solo bajo_consumo',async()=>{
    const calls=[];
    const {ctx,root}=createHarness(async(cmd,args)=>{
        calls.push({cmd,args});
        if(cmd==='get_settings_batch')return JSON.stringify({BatteryProtection:'false',ChargeLimit:'80'});
        if(cmd==='get_battery_status')return JSON.stringify({percentage:'75',state:'discharging',energy_rate:'8.5 W',energy_full:'60',energy_full_design:'62'});
        if(cmd==='check_hw_features')return JSON.stringify({perf_supported:true,charge_limit_supported:false,performance_mode:'balanced'});
        if(cmd==='get_battery_history')return '[]';
        if(cmd==='get_charging_info')return JSON.stringify({ok:false});
        if(cmd==='get_power_profile_history')return '[]';
        if(cmd==='get_power_actions')return JSON.stringify({bajo:20});
        if(cmd==='bookos_get_config')return JSON.stringify({bajo_consumo:false,bateria_porcentaje:true,bateria_tiempo:true,bateria_colores:true});
        if(cmd==='bookos_apply_config')return JSON.stringify({ok:true});
        return '{}';
    });

    await ctx._renderBateriaContent(root);
    const toggle=root.querySelector('[data-toggle="bajo-consumo"]');
    assert.ok(toggle,'Debe existir el interruptor de bajo consumo');
    assert.equal(toggle.classList.contains('active'),false);
    const desc=toggle.parentElement.querySelector('.ds');
    assert.equal(desc.dataset.custom,'1');

    await toggle.click();
    assert.equal(toggle.classList.contains('active'),true);
    const apply=calls.find(c=>c.cmd==='bookos_apply_config');
    assert.deepEqual(JSON.parse(JSON.stringify(apply.args)),{config:{bajo_consumo:true}});
    assert.match(desc.textContent,/48 Hz/);
});

test('Touchpad/ratón y Accesibilidad: agitar_cursor en ambas páginas y preserva pestañas',async()=>{
    const calls=[];
    const {ctx,root}=createHarness(async(cmd,args)=>{
        calls.push({cmd,args});
        if(cmd==='bookos_get_config')return JSON.stringify({
            velocidad_touchpad:0,velocidad_raton:0,toque_para_clic:true,scroll_natural:true,scroll_natural_raton:false,agitar_cursor:true,
            alto_contraste:false,efectos:'completos',bloqueo_animaciones:true,actividades_animaciones:true,
        });
        if(cmd==='bookos_apply_config')return JSON.stringify({ok:true});
        return '{}';
    });

    await ctx.desktop.input(root);
    assert.equal(root.querySelectorAll('.detail-card').length,3);
    const raton=root.querySelector('[data-toggle="scroll_natural_raton"]');
    const touchpad=root.querySelector('[data-toggle="scroll_natural"]');
    assert.equal(raton.classList.contains('active'),false);
    await raton.click();
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).args)),{config:{scroll_natural_raton:true}});
    assert.ok(touchpad.classList.contains('active'));
    await touchpad.click();
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).args)),{config:{scroll_natural:false}});
    assert.ok(raton.classList.contains('active'));
    const tInput=root.querySelector('[data-toggle="agitar_cursor"]');
    assert.ok(tInput&&tInput.classList.contains('active'));
    await tInput.click();
    assert.equal(tInput.classList.contains('active'),false);
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).args)),{config:{agitar_cursor:false}});

    calls.length=0;
    await ctx.desktop.accessibility(root);
    const tAcc=root.querySelector('[data-toggle="agitar_cursor"]');
    assert.ok(tAcc&&tAcc.classList.contains('active'));
    await tAcc.click();
    assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1).args)),{config:{agitar_cursor:false}});
});

test('Notificaciones: modos de concentración, auto_juego, apps permitidas y apps silenciadas',async()=>{
    const calls=[];
    let rejectNext=false;
    const {ctx,root,popovers,toasts}=createHarness(async(cmd,args)=>{
        calls.push({cmd,args});
        if(cmd==='bookos_get_config')return JSON.stringify({
            tema_efectivo:'oscuro',acento:'azul',efectos:'completos',
            notificaciones_silenciadas:['Discord'],
            modo_concentracion:'trabajo',
            concentracion_auto_juego:true,
            concentracion_permitidas:{trabajo:['Mail','Calendar'],estudio:['Notes']},
        });
        if(cmd==='get_current_wallpaper')return JSON.stringify({path:''});
        if(cmd==='get_bookos_setting')return JSON.stringify({value:'true'});
        if(cmd==='get_dnd_status')return JSON.stringify({dnd_active:false});
        if(cmd==='bookos_apply_config'){
            if(rejectNext)throw new Error('rechazado por compositor');
            return JSON.stringify({ok:true});
        }
        return '{}';
    });

    await ctx.desktop.notifications(root);
    assert.ok(root.querySelector('#noti-modo-btn'));
    assert.match(root.querySelector('#noti-muted-list').textContent,/Discord/);
    assert.match(root.querySelector('#noti-perm-list').textContent,/Mail/);
    assert.match(root.querySelector('#noti-perm-list').textContent,/Calendar/);

    // Focus mode selector sends only modo_concentracion
    await root.querySelector('#noti-modo-btn').click();
    assert.equal(popovers.length,1);
    await popovers[0].onSelect('estudio');
    assert.deepEqual(
        JSON.parse(JSON.stringify(calls.filter(c=>c.cmd==='bookos_apply_config').at(-1).args)),
        {config:{modo_concentracion:'estudio'}}
    );
    // Tab should have switched to estudio showing Notes
    assert.match(root.querySelector('#noti-perm-list').textContent,/Notes/);

    // Add allowed app in estudio without losing trabajo
    const permIn=root.querySelector('#noti-perm-in');
    permIn.value='Slack';
    await root.querySelector('#noti-perm-add').click();
    assert.deepEqual(
        JSON.parse(JSON.stringify(calls.filter(c=>c.cmd==='bookos_apply_config').at(-1).args)),
        {config:{concentracion_permitidas:{trabajo:['Mail','Calendar'],estudio:['Notes','Slack']}}}
    );
    assert.equal(permIn.value,'');

    // Reject comma in app name without calling ApplyConfig
    const countBefore=calls.length;
    permIn.value='Bad,App';
    await root.querySelector('#noti-perm-add').click();
    assert.equal(calls.length,countBefore);
    assert.ok(toasts.some(t=>/comas/.test(t.raw)));

    // Muted apps: add & unmute sends only notificaciones_silenciadas
    const muteIn=root.querySelector('#noti-mute-in');
    muteIn.value='Steam';
    await root.querySelector('#noti-mute-add').click();
    assert.deepEqual(
        JSON.parse(JSON.stringify(calls.filter(c=>c.cmd==='bookos_apply_config').at(-1).args)),
        {config:{notificaciones_silenciadas:['Discord','Steam']}}
    );
    await root.querySelector('[data-mute-rm="0"]').click();
    assert.deepEqual(
        JSON.parse(JSON.stringify(calls.filter(c=>c.cmd==='bookos_apply_config').at(-1).args)),
        {config:{notificaciones_silenciadas:['Steam']}}
    );

    // Fullscreen auto focus toggle
    const autoJuego=root.querySelector('[data-toggle="concentracion_auto_juego"]');
    await autoJuego.click();
    assert.deepEqual(
        JSON.parse(JSON.stringify(calls.filter(c=>c.cmd==='bookos_apply_config').at(-1).args)),
        {config:{concentracion_auto_juego:false}}
    );

    // Error on muted removal leaves list intact
    rejectNext=true;
    await root.querySelector('[data-mute-rm="0"]').click();
    assert.match(root.querySelector('#noti-muted-list').textContent,/Steam/);
    assert.ok(toasts.some(t=>/rechazado por compositor/.test(t.raw)));
});

test('Traducciones EN: todas las nuevas cadenas existen y son idempotentes',()=>{
    const {ctx}=createHarness(async()=>'{}',{lang:'en'});
    const nuevas=[
        'Sin límite','Límite de refresco','Límite de refresco VRR',
        'Limita la frecuencia máxima en modo variable','Se aplica al activar la frecuencia variable',
        'Apertura de ventanas','Normal','Maximizada','Pantalla completa',
        'Tamaño flotante por defecto','Ocupa el área útil respetando panel y dock',
        'Pantalla completa real, sin panel ni dock','Modo de bajo consumo',
        'Activa el perfil de ahorro, limita VRR a 48 Hz, reduce efectos visuales y congela fondos animados',
        'Modo de bajo consumo activado','Modo de bajo consumo desactivado',
        'Puntero','Agitar el ratón para encontrar el cursor',
        'Agranda el cursor brevemente al agitar el ratón o el touchpad',
        'Concentración','Modo de concentración','Modos de concentración',
        'Desactivado','Trabajo','Estudio','Juego','No molestar',
        'Recibe todas las notificaciones',
        'Solo avisos de las apps permitidas para trabajo',
        'Solo avisos de las apps permitidas para estudio',
        'Solo avisos de las apps permitidas mientras juegas',
        'Bloquea avisos no urgentes',
        'Silencia avisos salvo de las aplicaciones permitidas',
        'Activar concentración automáticamente a pantalla completa',
        'Activa el modo Juego al abrir una app o juego a pantalla completa',
        'Aplicaciones permitidas','Sus avisos pasan aunque este modo esté activo',
        'No hay aplicaciones permitidas para este modo.',
        'Aplicaciones silenciadas',
        'Sus avisos no aparecen en pantalla. También puedes gestionarlas desde el menú ⋯ de las notificaciones del panel.',
        'No hay aplicaciones silenciadas.','Nombre de la aplicación','Añadir','Quitar',
        'Quitar silencio','El nombre no puede contener comas','Esa aplicación ya está en la lista',
        'Añadir aplicación silenciada','Añadir aplicación permitida','No molestar · Concentración',
    ];
    for(const es of nuevas){
        const en=ctx._tr(es);
        if(es==='Normal')assert.equal(en,'Normal');
        else assert.notEqual(en,es,`Falta traducción EN para: ${es}`);
        assert.equal(ctx._tr(en),en,`Doble traducción rompe: ${es} -> ${en}`);
    }
    assert.equal(ctx.t('notifications_sub'),'Do not disturb · Focus');
});
