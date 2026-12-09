/* base.js — theme toggle, reveal-on-scroll, and sample pager */
(function(){
'use strict';
var root = document.documentElement;

/* ---- theme: device default, manual override saved ---- */
var btn = document.getElementById('themeBtn');
function paint(){ if(btn) btn.textContent = root.dataset.theme === 'dark' ? '☀' : '☾'; }
paint();
if(btn) btn.addEventListener('click', function(){
  var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  localStorage.setItem('theme', next);
  paint();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function(e){
  if(!localStorage.getItem('theme')){
    root.dataset.theme = e.matches ? 'dark' : 'light';
    paint();
  }
});

/* ---- reveal on scroll ---- */
var els = document.querySelectorAll('.reveal');
if('IntersectionObserver' in window){
  var io = new IntersectionObserver(function(es){
    es.forEach(function(en){
      if(en.isIntersecting){ en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, {threshold:.12});
  els.forEach(function(el,i){ el.style.transitionDelay = (i%6*.06)+'s'; io.observe(el); });
}else{
  els.forEach(function(el){ el.classList.add('in'); });
}

/* ---- pager: prev / gallery / next + arrow keys ---- */
var m = location.pathname.match(/sample-(\d+)\.html$/);
if(m){
  var n = parseInt(m[1],10), total = 20;
  var prev = ((n + total - 2) % total) + 1;
  var next = (n % total) + 1;
  function f(x){ return 'sample-' + String(x).padStart(2,'0') + '.html'; }
  var p = document.createElement('nav');
  p.className = 'pager';
  p.setAttribute('aria-label','Sample navigation');
  p.innerHTML =
    '<a href="' + f(prev) + '" aria-label="Previous sample">←</a>' +
    '<a href="index.html" aria-label="Back to gallery">' + String(n).padStart(2,'0') + ' / 20</a>' +
    '<a href="' + f(next) + '" aria-label="Next sample">→</a>';
  document.body.appendChild(p);
  addEventListener('keydown', function(e){
    if(e.target.matches('input,textarea,select')) return;
    if(e.key === 'ArrowLeft')  location.href = f(prev);
    if(e.key === 'ArrowRight') location.href = f(next);
  });
}
})();
