const _sessionCaches=new WeakMap();
function cacheFor(invoke){
    let map=_sessionCaches.get(invoke);
    if(!map){map=new Map();_sessionCaches.set(invoke,map);}
    return map;
}
const cacheKey=(path,hero)=>`${hero?'1':'0'}:${path}`;

export function getCachedPreview(invoke,path,hero=false){
    if(!invoke||!path)return '';
    return cacheFor(invoke).get(cacheKey(path,hero))||'';
}

export function primePreviewCache(invoke,path,url,hero=false){
    if(!invoke||!path||!url)return;
    cacheFor(invoke).set(cacheKey(path,hero),url);
}

// Create this loader only when the picker opens. Keep image work out of scroll.
export function setupWallpaperPreviews(container, invoke, assetUrl, options={}){
    const queue=new Set(),observed=new WeakSet(),inflight=new WeakSet(),loaded=new WeakMap();
    const commits=[];
    const memCache=cacheFor(invoke);
    const limit=options.concurrency??Math.min(6,Math.max(4,Math.floor((globalThis.navigator?.hardwareConcurrency||8)/2)));
    const scrollDelay=options.scrollDelayMs??80;
    const anchor=container.querySelector('#wp-grid');
    const scrollRoot=anchor.closest?.('.detail-view');
    let running=0,disposed=false,scrolling=false,idleTimer;
    const isHero=img=>img.id==='wp-screen-img'||img.dataset?.previewHero==='1';
    const enqueueFront=img=>{
        const pending=[...queue];
        queue.clear();queue.add(img);
        for(const item of pending)if(item!==img)queue.add(item);
    };
    const applyLoaded=(img,path,url)=>{
        if(img.isConnected&&img.dataset.previewPath===path){
            img.style.opacity='1';
            img.src=assetUrl(url);
            loaded.set(img,path);
            observer.unobserve(img);
        }
    };
    const commitCached=(img,path,url)=>{
        if(scrolling)commits.push(()=>applyLoaded(img,path,url));
        else applyLoaded(img,path,url);
    };
    const pump=()=>{
        if(disposed||scrolling)return;
        commits.splice(0).forEach(commit=>commit());
        while(running<limit&&queue.size){
            const img=queue.values().next().value;
            queue.delete(img);
            if(!img.isConnected||inflight.has(img))continue;
            const path=img.dataset.previewPath;
            if(!path||loaded.get(img)===path)continue;
            const hero=isHero(img);
            const cached=memCache.get(cacheKey(path,hero));
            if(cached){applyLoaded(img,path,cached);continue;}
            running++;
            inflight.add(img);
            invoke('wallpaper_preview',{path,hero})
                .then(url=>{
                    memCache.set(cacheKey(path,hero),url);
                    commits.push(()=>applyLoaded(img,path,url));
                })
                .catch(()=>{
                    commits.push(()=>{
                        if(img.dataset.previewPath===path)img.style.opacity='0';
                    });
                })
                .finally(()=>{
                    running--;inflight.delete(img);
                    if(img.dataset.previewPath!==path&&img.isConnected)queue.add(img);
                    pump();
                });
        }
    };
    const onScroll=()=>{
        scrolling=true;
        clearTimeout(idleTimer);
        idleTimer=setTimeout(()=>{scrolling=false;pump();},scrollDelay);
    };
    scrollRoot?.addEventListener('scroll',onScroll,{passive:true});
    const observer=new IntersectionObserver(entries=>{
        for(const entry of entries){
            if(entry.isIntersecting){
                const img=entry.target;
                if(inflight.has(img))continue;
                const path=img.dataset.previewPath;
                const cached=path&&memCache.get(cacheKey(path,isHero(img)));
                if(cached)commitCached(img,path,cached);
                else if(isHero(img))enqueueFront(img);
                else queue.add(img);
            }else queue.delete(entry.target);
        }
        pump();
    },{root:scrollRoot||null,rootMargin:'300px'});
    const observe=root=>root.querySelectorAll('img[data-preview-path]').forEach(img=>{
        if(!observed.has(img)&&img.dataset.previewPath){observed.add(img);observer.observe(img);}
    });
    observe(container);
    const onImgError=e=>{
        if(disposed)return;
        const img=e?.target;
        if(!img?.dataset)return;
        const origPath=img.dataset.previewSrc;
        if(origPath){
            memCache.delete(cacheKey(origPath,isHero(img)));
            delete img.dataset.previewSrc;
            img.removeAttribute?.('src');
            update(img,origPath);
        }else if(img.dataset.previewPath){
            img.style.opacity='0';
        }
    };
    container.addEventListener?.('error',onImgError,true);
    const dispose=()=>{
        disposed=true;queue.clear();commits.length=0;clearTimeout(idleTimer);
        observer.disconnect();leave.disconnect();
        scrollRoot?.removeEventListener('scroll',onScroll);
        container.removeEventListener?.('error',onImgError,true);
    };
    const leave=new MutationObserver(()=>{if(!anchor.isConnected)dispose();});
    leave.observe(anchor.parentElement,{childList:true});
    if(typeof window!=='undefined')(window._pageCleanups ||= []).push(dispose);
    const update=(img,path,placeholderSrc='')=>{
        if(disposed||!img)return;
        if(img.dataset?.previewSrc!==undefined)delete img.dataset.previewSrc;
        img.dataset.previewPath=path;
        observer.unobserve(img);
        const hero=isHero(img);
        const cached=path&&memCache.get(cacheKey(path,hero));
        if(cached){
            queue.delete(img);
            commitCached(img,path,cached);
            return;
        }
        if(placeholderSrc){
            img.style.opacity='1';
            img.src=placeholderSrc;
        }
        enqueueFront(img);
        pump();
    };
    update.observe=observe;
    return update;
}
