(() => {
  "use strict";
  const d = document.querySelector("#hatira-dialog");
  let trigger = null;
  if(d){
    document.querySelectorAll("#kitaplar .hatira-photo").forEach(b => b.addEventListener("click", () => {
      trigger=b; const im=d.querySelector("img"); im.src=b.dataset.img; im.alt=b.dataset.alt; d.showModal();
    }));
    d.querySelector("button").addEventListener("click", () => d.close());
    d.addEventListener("close", () => { if(trigger)trigger.focus(); });
  }
  const entries = [...document.querySelectorAll("#kitaplar .peron-durak > .hatiralar")];
  entries.forEach(h => {
    const v=h.querySelector("video"), poster=h.querySelector(".film-poster"), over=h.querySelector(".overplay"), play=h.querySelector(".hatira-izle"), err=h.querySelector(".film-hata");
    if(!v || !poster || !over || !play)return;
    function reset(){ v.pause(); v.hidden=true; poster.hidden=false; over.hidden=false; }
    async function watch(){
      entries.forEach(other => {if(other!==h){ const ov=other.querySelector("video"); if(ov)ov.pause(); }});
      if(!v.getAttribute("src"))v.src=v.dataset.video;
      v.hidden=false; poster.hidden=true; over.hidden=true;
      if(err){err.hidden=true;err.textContent="";}
      try{await v.play();}
      catch(e){reset();if(err){err.hidden=false;err.textContent="Film başlatılamadı. Yeniden deneyebilirsin.";}}
    }
    over.addEventListener("click",watch); play.addEventListener("click",watch);
    v.addEventListener("ended",reset);
    h.addEventListener("toggle",()=>{if(!h.open)reset();});
  });
})();