/* design review only: repeats list rows so the extra rows a compact screen can hold are visible */
addEventListener('load',()=>{setTimeout(()=>{document.querySelectorAll('.phone .scroll').forEach(sc=>{
  let best=null,bh=0;
  sc.querySelectorAll('.grid,.col').forEach(c=>{
    if(c.querySelector('.hero-act')||c.closest('.sheet')||c.closest('.chips')||c.classList.contains('scroll'))return;
    const kids=[...c.children].filter(k=>k.offsetHeight>36);
    const tok=k=>/card/.test(k.className)?'card':String(k.className).split(' ')[0];if(((kids.length>=2&&kids.every(k=>tok(k)===tok(kids[0])))||(kids.length===1&&/card/.test(kids[0].className)))&&c.offsetHeight>bh){best=c;bh=c.offsetHeight}});
  if(!best){const cards=[...sc.children].filter(k=>/card/.test(k.className)&&k.offsetHeight>36);const last=cards[cards.length-1];if(!last)return;let n=0;while(sc.scrollHeight<=sc.clientHeight+30&&n<30){const k=last.cloneNode(true);k.setAttribute('data-fill','1');last.parentNode.appendChild(k);n++}return}
  const kids=[...best.children].filter(k=>k.offsetHeight>36);
  const cols=getComputedStyle(best).display==='grid'?Math.max(1,getComputedStyle(best).gridTemplateColumns.split(' ').length):1;
  let i=0,n=0;
  while(sc.scrollHeight<=sc.clientHeight+30&&n<40){for(let c=0;c<cols;c++){const k=kids[(i++)%kids.length].cloneNode(true);k.setAttribute('data-fill','1');best.appendChild(k)}n++}
})},120)});
