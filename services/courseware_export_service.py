"""
课件导出服务 — PPTX / 离线 HTML / MP4

- slides JSON 与 classroom scenes 双格式输入，服务端统一规范化
- PPTX：python-pptx 自行排版（主题 #E8833A 琥珀橙 / 深底 #121212，16:9）
  说明：services/pptx_export_service.py 的 PPT_STYLES 无琥珀橙深底主题，
  且无「测验页 + 教师版/学生版答案控制」布局，故此处自行排版。
- 离线 HTML：单文件自包含（CSS/JS 全内联，无外部 CDN），含播放器、
  测验交互、讨论气泡、4 个 canvas 小模拟器、白板 SVG 重放、TTS 内联音频。
- MP4：Pillow 渲染 1920x1080 帧 + TTS 配音 + ffmpeg 合成（-movflags +faststart）；
  ffmpeg 缺失时降级为「PNG 帧 + 音频 ZIP 包」。

导出文件统一写入项目 exports/ 目录；记录写入 ai_resources.courseware_exports。
"""
from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import wave
import zipfile
from datetime import datetime
from typing import Any

from core.logger import error, info, warning

# ==================== 常量 ====================

EXPORT_DIR = "exports"
CJK_FONT = "Microsoft YaHei"

THEME = {
    "bg": "121212",          # 深底
    "panel": "1E1E1E",
    "accent": "E8833A",      # 琥珀橙
    "accent_soft": "F2A66B",
    "text": "F5F5F5",
    "text_dim": "B8B8B8",
    "ok": "4CAF50",
    "bad": "E05C5C",
}

FFMPEG_INSTALL_HINT = (
    "未检测到 ffmpeg，无法合成 MP4。请安装 ffmpeg 后重试："
    "1) winget install Gyan.FFmpeg；2) choco install ffmpeg；3) 下载 https://ffmpeg.org 并将其 bin 目录加入 PATH。"
    "本次已降级导出「PNG 帧 + 配音」ZIP 包，可自行用 ffmpeg 合成。"
)

_SIM_JS = r"""
// ===== 4 个纯 JS canvas 小模拟器（离线可用，无外部依赖） =====
function mkSlider(parent, label, min, max, step, val, onChange) {
  var wrap = document.createElement('label');
  wrap.className = 'sim-slider';
  var span = document.createElement('span');
  span.textContent = label;
  var input = document.createElement('input');
  input.type = 'range';
  input.min = min; input.max = max; input.step = step; input.value = val;
  input.addEventListener('input', function () {
    var v = parseFloat(input.value);
    span.textContent = label + ' ' + v;
    onChange(v);
  });
  span.textContent = label + ' ' + val;
  wrap.appendChild(span); wrap.appendChild(input);
  parent.appendChild(wrap);
  return input;
}

function simPendulum(canvas, params) {
  var ctx = canvas.getContext('2d');
  var p = { len: (params && params.length) || 140, g: (params && params.gravity) || 1, damp: (params && params.damping) || 0.995 };
  var ang = 0.6, vel = 0, raf = 0;
  function draw() {
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#181818'; ctx.fillRect(0, 0, w, h);
    var ox = w / 2, oy = 30;
    vel += (-p.g * 0.0025) * Math.sin(ang) * (p.len / 140);
    vel *= p.damp; ang += vel;
    var x = ox + p.len * Math.sin(ang), y = oy + p.len * Math.cos(ang);
    ctx.strokeStyle = '#E8833A'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = '#F5F5F5'; ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#E8833A'; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();
    raf = requestAnimationFrame(draw);
  }
  draw();
  return {
    controls: function (box) {
      mkSlider(box, '摆长', 60, 240, 1, p.len, function (v) { p.len = v; });
      mkSlider(box, '重力', 0.2, 3, 0.1, p.g, function (v) { p.g = v; });
      mkSlider(box, '阻尼', 0.95, 1, 0.001, p.damp, function (v) { p.damp = v; });
      var btn = document.createElement('button');
      btn.className = 'sim-btn'; btn.textContent = '重置角度';
      btn.addEventListener('click', function () { ang = 0.6; vel = 0; });
      box.appendChild(btn);
    },
    stop: function () { cancelAnimationFrame(raf); }
  };
}

function simWave(canvas, params) {
  var ctx = canvas.getContext('2d');
  var p = { amp: (params && params.amplitude) || 40, freq: (params && params.frequency) || 2, speed: (params && params.speed) || 1 };
  var t = 0, raf = 0;
  function draw() {
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#181818'; ctx.fillRect(0, 0, w, h);
    for (var k = 0; k < 3; k++) {
      ctx.beginPath();
      for (var x = 0; x <= w; x += 4) {
        var y = h / 2 + p.amp * Math.sin((x / w) * Math.PI * 2 * p.freq + t + k * 0.7) * (1 - k * 0.25);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = k === 0 ? '#E8833A' : (k === 1 ? '#F2A66B' : '#8C5A2E');
      ctx.lineWidth = 2.5 - k * 0.6; ctx.stroke();
    }
    t += 0.04 * p.speed;
    raf = requestAnimationFrame(draw);
  }
  draw();
  return {
    controls: function (box) {
      mkSlider(box, '振幅', 10, 90, 1, p.amp, function (v) { p.amp = v; });
      mkSlider(box, '频率', 0.5, 8, 0.1, p.freq, function (v) { p.freq = v; });
      mkSlider(box, '速度', 0.1, 4, 0.1, p.speed, function (v) { p.speed = v; });
    },
    stop: function () { cancelAnimationFrame(raf); }
  };
}

function simSorting(canvas, params) {
  var ctx = canvas.getContext('2d');
  var n = 24, arr = [], i = 0, j = 0, raf = 0, speed = (params && params.speed) || 4, done = false;
  function reset() {
    arr = []; for (var k = 0; k < n; k++) arr.push(Math.random());
    i = 0; j = 0; done = false;
  }
  reset();
  function draw() {
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#181818'; ctx.fillRect(0, 0, w, h);
    var bw = w / n;
    for (var k = 0; k < n; k++) {
      ctx.fillStyle = (k === j || k === j + 1) && !done ? '#E8833A' : '#5A5A5A';
      ctx.fillRect(k * bw + 2, h - arr[k] * (h - 20), bw - 4, arr[k] * (h - 20));
    }
    if (!done) {
      for (var s = 0; s < speed; s++) {
        if (j >= n - 1 - i) { j = 0; i++; if (i >= n - 1) { done = true; break; } }
        if (arr[j] > arr[j + 1]) { var tmp = arr[j]; arr[j] = arr[j + 1]; arr[j + 1] = tmp; }
        j++;
      }
    }
    raf = requestAnimationFrame(draw);
  }
  draw();
  return {
    controls: function (box) {
      mkSlider(box, '速度', 1, 20, 1, speed, function (v) { speed = v; });
      var btn = document.createElement('button');
      btn.className = 'sim-btn'; btn.textContent = '重新随机';
      btn.addEventListener('click', reset);
      box.appendChild(btn);
    },
    stop: function () { cancelAnimationFrame(raf); }
  };
}

function simGraph3d(canvas, params) {
  var ctx = canvas.getContext('2d');
  var p = { rot: (params && params.speed) || 0.6, hgt: (params && params.height) || 60, dens: (params && params.density) || 12 };
  var a = 0, raf = 0;
  function draw() {
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = '#181818'; ctx.fillRect(0, 0, w, h);
    var cx = w / 2, cy = h / 2, s = Math.min(w, h) / 3.4;
    a += 0.01 * p.rot;
    function prj(x, y, z) {
      var X = x * Math.cos(a) - z * Math.sin(a);
      var Z = x * Math.sin(a) + z * Math.cos(a);
      var Y = y * Math.cos(0.5) - Z * Math.sin(0.5);
      return [cx + X * s, cy + Y * s * 0.6];
    }
    var d = Math.max(4, Math.round(p.dens));
    for (var i = 0; i < d; i++) {
      ctx.beginPath();
      for (var k = 0; k <= d; k++) {
        var x = (i / d) * 2 - 1, z = (k / d) * 2 - 1;
        var y = p.hgt / 120 * Math.sin(x * 2.2) * Math.cos(z * 2.2);
        var pt = prj(x, y, z);
        if (k === 0) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.strokeStyle = 'rgba(232,131,58,0.75)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.beginPath();
      for (var k2 = 0; k2 <= d; k2++) {
        var x2 = (k2 / d) * 2 - 1, z2 = (i / d) * 2 - 1;
        var y2 = p.hgt / 120 * Math.sin(x2 * 2.2) * Math.cos(z2 * 2.2);
        var pt2 = prj(x2, y2, z2);
        if (k2 === 0) ctx.moveTo(pt2[0], pt2[1]); else ctx.lineTo(pt2[0], pt2[1]);
      }
      ctx.strokeStyle = 'rgba(242,166,107,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
    raf = requestAnimationFrame(draw);
  }
  draw();
  return {
    controls: function (box) {
      mkSlider(box, '转速', 0.1, 3, 0.1, p.rot, function (v) { p.rot = v; });
      mkSlider(box, '高度', 10, 140, 1, p.hgt, function (v) { p.hgt = v; });
      mkSlider(box, '网格密度', 5, 22, 1, p.dens, function (v) { p.dens = v; });
    },
    stop: function () { cancelAnimationFrame(raf); }
  };
}

var SIMS = { pendulum: simPendulum, wave: simWave, sorting: simSorting, graph3d: simGraph3d };
var SIM_LABELS = { pendulum: '单摆', wave: '波动', sorting: '排序', graph3d: '3D 曲面' };
"""

_HTML_CSS = r"""
*{margin:0;padding:0;box-sizing:border-box}
html,body{height:100%}
body{background:#121212;color:#F5F5F5;font-family:"Microsoft YaHei","PingFang SC",sans-serif;overflow:hidden}
#app{display:flex;flex-direction:column;height:100vh}
header{display:flex;align-items:center;justify-content:space-between;padding:14px 28px;border-bottom:1px solid rgba(232,131,58,.28);background:#161616}
header h1{font-size:20px;font-weight:600;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:70%}
#page-num{color:#E8833A;font-size:15px;letter-spacing:1px}
#main{flex:1;display:flex;min-height:0}
#stage-wrap{flex:1;display:flex;align-items:center;justify-content:center;padding:26px;min-width:0}
#stage{width:100%;max-width:1080px;min-height:420px;background:#1A1A1A;border:1px solid rgba(232,131,58,.25);border-radius:16px;padding:38px 44px;position:relative;overflow:auto}
.slide-title{font-size:30px;font-weight:700;color:#F5F5F5;margin-bottom:6px}
.slide-sub{font-size:16px;color:#F2A66B;margin-bottom:22px}
.title-rule{width:110px;height:4px;background:#E8833A;border-radius:2px;margin:12px 0 26px}
.bullet{display:flex;gap:14px;align-items:flex-start;margin:14px 0;font-size:19px;line-height:1.7;color:#EDEDED}
.bullet .dot{width:10px;height:10px;border-radius:50%;background:#E8833A;margin-top:11px;flex:none}
.anim-in{opacity:0;transform:translateY(16px);animation:rise .55s ease forwards}
@keyframes rise{to{opacity:1;transform:translateY(0)}}
/* quiz */
.quiz-q{font-size:22px;font-weight:600;margin:10px 0 24px;line-height:1.6}
.quiz-opt{display:block;width:100%;text-align:left;background:#222;border:1px solid rgba(255,255,255,.12);color:#F5F5F5;padding:14px 18px;border-radius:12px;margin-bottom:12px;font-size:18px;cursor:pointer;transition:all .18s}
.quiz-opt:hover{border-color:#E8833A;background:#2a2118}
.quiz-opt.correct{border-color:#4CAF50;background:rgba(76,175,80,.16)}
.quiz-opt.wrong{border-color:#E05C5C;background:rgba(224,92,92,.14)}
.quiz-opt.reveal{border-color:#4CAF50}
.quiz-exp{display:none;margin-top:16px;padding:14px 18px;border-radius:12px;background:rgba(232,131,58,.12);border:1px solid rgba(232,131,58,.4);font-size:16px;line-height:1.7;color:#F2A66B}
/* discussion */
.bubble{max-width:82%;padding:14px 20px;border-radius:18px;background:#262119;border:1px solid rgba(232,131,58,.35);margin:12px 0;font-size:18px;line-height:1.7;color:#F5F5F5}
.bubble:nth-child(even){margin-left:auto;background:#222;border-color:rgba(255,255,255,.12)}
/* whiteboard svg */
.wb-svg{width:100%;height:360px;background:#0E0E0E;border-radius:14px;border:1px solid rgba(255,255,255,.1);margin:12px 0}
.wb-path{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2400;stroke-dashoffset:2400;animation:draw 1.4s ease forwards}
@keyframes draw{to{stroke-dashoffset:0}}
/* interactive */
.sim-tabs{display:flex;gap:10px;margin:8px 0 16px;flex-wrap:wrap}
.sim-tab{padding:8px 18px;border-radius:999px;border:1px solid rgba(232,131,58,.4);background:transparent;color:#F2A66B;font-size:15px;cursor:pointer}
.sim-tab.active{background:#E8833A;color:#2A1600;font-weight:600}
.sim-body{display:flex;gap:22px;flex-wrap:wrap}
.sim-body canvas{width:520px;max-width:100%;height:320px;border-radius:12px;background:#181818;border:1px solid rgba(255,255,255,.1)}
.sim-ctrl{flex:1;min-width:220px;display:flex;flex-direction:column;gap:12px}
.sim-slider{display:flex;flex-direction:column;gap:6px;font-size:14px;color:#CFCFCF}
.sim-slider input{accent-color:#E8833A}
.sim-btn{padding:9px 16px;border-radius:10px;border:none;background:#E8833A;color:#2A1600;font-size:14px;font-weight:600;cursor:pointer;width:fit-content}
/* narration */
#narration-panel{width:290px;flex:none;border-left:1px solid rgba(232,131,58,.22);background:#151515;padding:22px 20px;overflow:auto}
#narration-panel h3{font-size:15px;color:#E8833A;margin-bottom:12px;letter-spacing:1px}
#narration-text{font-size:15px;line-height:1.9;color:#CFCFCF;white-space:pre-wrap}
#narration-audio{width:100%;margin-top:18px}
/* footer */
footer{display:flex;align-items:center;gap:18px;padding:16px 28px;border-top:1px solid rgba(232,131,58,.28);background:#161616}
.nav-btn{width:46px;height:46px;border-radius:12px;border:1px solid rgba(232,131,58,.5);background:transparent;color:#E8833A;font-size:22px;cursor:pointer;transition:all .15s}
.nav-btn:hover{background:#E8833A;color:#2A1600}
#progress{flex:1;height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}
#progress-bar{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#E8833A,#F2A66B);transition:width .3s}
@media(max-width:860px){#main{flex-direction:column}#narration-panel{width:100%;border-left:none;border-top:1px solid rgba(232,131,58,.22)}}
"""

_HTML_PLAYER_JS = r"""
(function(){
  var DATA = JSON.parse(document.getElementById('courseware-data').textContent);
  var slides = DATA.slides || [];
  var idx = 0, simState = null;
  var stage = document.getElementById('stage');
  var pageNum = document.getElementById('page-num');
  var bar = document.getElementById('progress-bar');
  var narText = document.getElementById('narration-text');
  var narAudio = document.getElementById('narration-audio');

  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  function stopSim(){ if(simState && simState.stop){ try{ simState.stop(); }catch(e){} } simState = null; }

  function renderSlideBody(s){
    var html = '<div class="slide-title anim-in">'+esc(s.title||'')+'</div>';
    if(s.subtitle) html += '<div class="slide-sub anim-in" style="animation-delay:.08s">'+esc(s.subtitle)+'</div>';
    html += '<div class="title-rule anim-in" style="animation-delay:.12s"></div>';
    var st = s.type || 'slide';

    if(st === 'quiz' && s.quiz){
      html += '<div class="quiz-q anim-in" style="animation-delay:.15s">'+esc(s.quiz.question||'')+'</div>';
      var opts = s.quiz.options || [];
      for(var i=0;i<opts.length;i++){
        html += '<button class="quiz-opt anim-in" data-i="'+i+'" style="animation-delay:'+(0.2+i*0.08)+'s">'
             +  String.fromCharCode(65+i)+'. '+esc(opts[i])+'</button>';
      }
      var exp = s.quiz.explanation ? ('【解析】'+s.quiz.explanation) : '';
      if(typeof s.quiz.answer_index === 'number' && s.quiz.answer_index >= 0 && opts[s.quiz.answer_index]){
        exp = '【答案】'+String.fromCharCode(65+s.quiz.answer_index)+'. '+opts[s.quiz.answer_index]+(exp?('\n'+exp):'');
      }
      html += '<div class="quiz-exp" id="quiz-exp">'+esc(exp)+'</div>';
    } else if(st === 'discussion'){
      var bubbles = s.bubbles || s.content || [];
      for(var j=0;j<bubbles.length;j++){
        html += '<div class="bubble anim-in" style="animation-delay:'+(0.15+j*0.45)+'s">'+esc(bubbles[j])+'</div>';
      }
    } else if(s.whiteboard && (s.whiteboard.actions||[]).length){
      html += '<div class="wb-svg anim-in" style="animation-delay:.15s">'+buildWbSvg(s.whiteboard.actions)+'</div>';
      var wbBullets = s.content || [];
      for(var w=0;w<wbBullets.length;w++){
        html += '<div class="bullet anim-in" style="animation-delay:'+(0.25+w*0.12)+'s"><span class="dot"></span><span>'+esc(wbBullets[w])+'</span></div>';
      }
    } else {
      var bullets = s.content || [];
      for(var k=0;k<bullets.length;k++){
        html += '<div class="bullet anim-in" style="animation-delay:'+(0.18+k*0.12)+'s"><span class="dot"></span><span>'+esc(bullets[k])+'</span></div>';
      }
      if(s.interactive){
        html += '<div class="sim-tabs" id="sim-tabs"></div><div class="sim-body"><canvas id="sim-canvas" width="520" height="320"></canvas><div class="sim-ctrl" id="sim-ctrl"></div></div>';
      }
    }
    return html;
  }

  function buildWbSvg(actions){
    var svg = '<svg viewBox="0 0 900 360" preserveAspectRatio="xMidYMid meet" width="100%" height="360">';
    for(var i=0;i<actions.length;i++){
      var a = actions[i], color = a.color || '#E8833A', w = a.width || 3, delay = (0.25 + i*0.5).toFixed(2);
      var style = 'style="animation-delay:'+delay+'s"';
      if((a.kind==='stroke'||a.kind==='path') && (a.points||[]).length){
        var d = '';
        for(var p=0;p<a.points.length;p++){
          var pt = a.points[p];
          var x = (pt[0]!=null?pt[0]:pt.x)||0, y = (pt[1]!=null?pt[1]:pt.y)||0;
          d += (p===0?'M':'L') + x + ' ' + y + ' ';
        }
        svg += '<path class="wb-path" d="'+d+'" stroke="'+color+'" stroke-width="'+w+'" '+style+'/>';
      } else if(a.kind==='line' && a.x1!=null){
        svg += '<path class="wb-path" d="M'+a.x1+' '+a.y1+' L'+a.x2+' '+a.y2+'" stroke="'+color+'" stroke-width="'+w+'" '+style+'/>';
      } else if(a.kind==='circle' && a.r!=null){
        svg += '<circle class="wb-path" cx="'+(a.cx||0)+'" cy="'+(a.cy||0)+'" r="'+a.r+'" stroke="'+color+'" stroke-width="'+w+'" '+style+'/>';
      } else if(a.kind==='rect'){
        svg += '<rect class="wb-path" x="'+(a.x||0)+'" y="'+(a.y||0)+'" width="'+(a.w||100)+'" height="'+(a.h||80)+'" stroke="'+color+'" stroke-width="'+w+'" '+style+'/>';
      } else if(a.kind==='text' && a.text){
        svg += '<text class="anim-in" x="'+(a.x||20)+'" y="'+(a.y||40)+'" fill="'+color+'" font-size="22" style="animation-delay:'+delay+'s">'+esc(a.text)+'</text>';
      }
    }
    svg += '</svg>';
    return svg;
  }

  function mountSim(s){
    var tabs = document.getElementById('sim-tabs');
    var canvas = document.getElementById('sim-canvas');
    var ctrl = document.getElementById('sim-ctrl');
    if(!tabs || !canvas) return;
    var kinds = ['pendulum','wave','sorting','graph3d'];
    var active = (s.interactive && SIMS[s.interactive.kind]) ? s.interactive.kind : 'pendulum';
    var params = (s.interactive && s.interactive.params) || {};
    function launch(kind){
      stopSim();
      ctrl.innerHTML = '';
      Array.prototype.forEach.call(tabs.children, function(b){ b.classList.toggle('active', b.getAttribute('data-k')===kind); });
      var fn = SIMS[kind];
      if(fn){ simState = fn(canvas, params); if(simState.controls) simState.controls(ctrl); }
    }
    tabs.innerHTML = '';
    kinds.forEach(function(k){
      var b = document.createElement('button');
      b.className = 'sim-tab' + (k===active?' active':'');
      b.setAttribute('data-k', k);
      b.textContent = SIM_LABELS[k] || k;
      b.addEventListener('click', function(){ launch(k); });
      tabs.appendChild(b);
    });
    launch(active);
  }

  function render(){
    stopSim();
    if(!slides.length){ stage.innerHTML = '<div class="slide-title">（空课件）</div>'; return; }
    idx = Math.max(0, Math.min(idx, slides.length-1));
    var s = slides[idx];
    stage.innerHTML = renderSlideBody(s);
    pageNum.textContent = (idx+1) + ' / ' + slides.length;
    bar.style.width = (((idx+1)/slides.length)*100).toFixed(1) + '%';

    // quiz 交互
    if(s.type==='quiz' && s.quiz){
      var expBox = document.getElementById('quiz-exp');
      Array.prototype.forEach.call(stage.querySelectorAll('.quiz-opt'), function(btn){
        btn.addEventListener('click', function(){
          var picked = parseInt(btn.getAttribute('data-i'), 10);
          Array.prototype.forEach.call(stage.querySelectorAll('.quiz-opt'), function(b2){
            b2.classList.remove('correct','wrong','reveal');
          });
          if(typeof s.quiz.answer_index === 'number' && picked === s.quiz.answer_index){
            btn.classList.add('correct');
          } else {
            btn.classList.add('wrong');
            var right = stage.querySelector('.quiz-opt[data-i="'+s.quiz.answer_index+'"]');
            if(right) right.classList.add('reveal');
          }
          if(expBox) expBox.style.display = 'block';
        });
      });
    }
    if(s.interactive) mountSim(s);

    // 旁白
    var nar = s.narration || s.notes || '';
    narText.textContent = nar || '（本页无旁白）';
    narAudio.innerHTML = '';
    if(s.audio_b64){
      var au = document.createElement('audio');
      au.controls = true;
      au.src = 'data:audio/mp3;base64,' + s.audio_b64;
      narAudio.appendChild(au);
    }
  }

  document.getElementById('prev').addEventListener('click', function(){ idx--; render(); });
  document.getElementById('next').addEventListener('click', function(){ idx++; render(); });
  document.addEventListener('keydown', function(e){
    if(e.key==='ArrowLeft'){ idx--; render(); }
    else if(e.key==='ArrowRight'){ idx++; render(); }
  });
  render();
})();
"""


def _tts(text: str) -> bytes | None:
    """TTS 间接层（便于测试 mock）。返回音频字节（mp3）或 None。"""
    try:
        from services.spark_client import spark_client

        return spark_client.text_to_speech(text)
    except Exception as e:  # TTS 失败不影响导出
        warning(f"课件导出 TTS 失败（继续导出纯文字）: {e}")
        return None


def _find_ffmpeg() -> str | None:
    """按约定顺序探测 ffmpeg，找不到返回 None。"""
    candidates = [
        shutil.which("ffmpeg"),
        os.path.join("tools", "ffmpeg", "ffmpeg.exe"),
        r"C:\ffmpeg\bin\ffmpeg.exe",
        os.path.expanduser(r"~\scoop\shims\ffmpeg.exe"),
        r"C:\ProgramData\chocolatey\bin\ffmpeg.exe",
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            return path
    return None


def _find_ffprobe() -> str | None:
    """探测 ffprobe（与 ffmpeg 同目录优先）。"""
    ff = _find_ffmpeg()
    if ff:
        cand = os.path.join(os.path.dirname(ff), "ffprobe.exe")
        if os.path.isfile(cand):
            return cand
    w = shutil.which("ffprobe")
    return w if w and os.path.isfile(w) else None


def _safe_filename(title: str, suffix: str = "") -> str:
    """清洗标题成安全文件名（保留中文）。"""
    name = re.sub(r'[\\/:*?"<>|\r\n\t]+', "_", (title or "未命名课件").strip())
    name = re.sub(r"\s+", "_", name).strip("._") or "未命名课件"
    return f"{name}{suffix}"


def _as_str_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        return [value] if value.strip() else []
    if isinstance(value, (list, tuple)):
        out = []
        for v in value:
            if isinstance(v, dict):
                speaker = v.get("speaker") or v.get("role") or ""
                text = v.get("text") or v.get("content") or ""
                out.append(f"{speaker}: {text}" if speaker else str(text))
            elif v is not None and str(v).strip():
                out.append(str(v))
        return out
    return [str(value)]


def _answer_index(quiz: dict) -> int | None:
    """把 answer 归一为选项下标（支持下标 / A-D / 选项原文）。"""
    options = [str(o) for o in (quiz.get("options") or [])]
    ans = quiz.get("answer")
    if ans is None or not options:
        return None
    if isinstance(ans, bool):
        return None
    if isinstance(ans, int):
        return ans if 0 <= ans < len(options) else None
    s = str(ans).strip()
    if not s:
        return None
    if s.isdigit():
        idx = int(s)
        return idx if 0 <= idx < len(options) else None
    if len(s) == 1 and s.upper() in "ABCDEFGHIJ":
        idx = ord(s.upper()) - ord("A")
        return idx if 0 <= idx < len(options) else None
    for i, opt in enumerate(options):
        if opt.strip() == s:
            return i
    return None


# ==================== scenes / slides 规范化 ====================

_SCENE_TYPES = {"slide", "discussion", "quiz", "whiteboard", "interactive", "roundtable"}


def _normalize_quiz(item: dict) -> dict | None:
    quiz = item.get("quiz")
    if isinstance(quiz, dict):
        q = {
            "question": str(quiz.get("question") or quiz.get("title") or item.get("question") or ""),
            "options": [str(o) for o in (quiz.get("options") or [])],
            "answer": quiz.get("answer", item.get("answer")),
            "explanation": str(quiz.get("explanation") or item.get("explanation") or ""),
        }
    elif item.get("question") or item.get("options"):
        q = {
            "question": str(item.get("question") or item.get("title") or ""),
            "options": [str(o) for o in (item.get("options") or [])],
            "answer": item.get("answer"),
            "explanation": str(item.get("explanation") or ""),
        }
    else:
        return None
    q["answer_index"] = _answer_index(q)
    return q


def _normalize_interactive(item: dict) -> dict | None:
    inter = item.get("interactive") or item.get("widget")
    if isinstance(inter, dict):
        widget = {
            "kind": str(inter.get("kind") or inter.get("type") or inter.get("name") or "pendulum"),
            "params": inter.get("params") or inter.get("config") or {},
            "caption": str(inter.get("caption") or inter.get("description") or item.get("caption") or ""),
        }
    elif inter or item.get("kind") in ("pendulum", "wave", "sorting", "graph3d"):
        widget = {
            "kind": str(item.get("kind") or item.get("simulator") or "pendulum"),
            "params": item.get("params") or {},
            "caption": str(item.get("caption") or ""),
        }
    else:
        return None
    if not isinstance(widget["params"], dict):
        widget["params"] = {}
    return widget


def _normalize_whiteboard(item: dict) -> dict | None:
    actions = item.get("actions") or item.get("strokes") or item.get("draw_actions")
    diagram = item.get("diagram") or item.get("diagram_description") or item.get("visual_description")
    if not actions and not diagram:
        return None
    norm_actions = []
    for act in actions or []:
        if not isinstance(act, dict):
            continue
        norm_actions.append({
            "kind": str(act.get("type") or act.get("kind") or "stroke"),
            "points": act.get("points") or [],
            "color": act.get("color") or "#E8833A",
            "width": act.get("width") or 3,
            "x1": act.get("x1"), "y1": act.get("y1"),
            "x2": act.get("x2"), "y2": act.get("y2"),
            "cx": act.get("cx"), "cy": act.get("cy"), "r": act.get("r"),
            "x": act.get("x"), "y": act.get("y"),
            "w": act.get("w"), "h": act.get("h"),
            "text": act.get("text") or "",
        })
    return {"actions": norm_actions, "diagram": str(diagram or "")}


def normalize_item(item: dict) -> dict:
    """单条 scene/slide → 统一幻灯片结构。"""
    item = item if isinstance(item, dict) else {"title": str(item)}
    stype = str(item.get("type") or "slide").strip().lower()
    title = str(item.get("title") or "").strip()
    subtitle = str(item.get("subtitle") or "").strip() or None
    content = _as_str_list(item.get("content") or item.get("bullets") or item.get("points") or item.get("key_points"))
    notes_parts = [n for n in [str(item.get("notes") or "").strip()] if n]
    narration = str(item.get("narration") or item.get("script") or item.get("teacher_note") or "").strip() or None

    slide: dict[str, Any] = {
        "type": "slide",
        "title": title,
        "subtitle": subtitle,
        "content": content,
        "notes": "",
        "narration": narration,
        "quiz": None,
        "interactive": None,
        "whiteboard": None,
        "bubbles": None,
    }

    if stype == "quiz":
        slide["type"] = "quiz"
        slide["quiz"] = _normalize_quiz(item)
    elif stype in ("discussion", "roundtable"):
        slide["type"] = "discussion"
        bubbles = _as_str_list(
            item.get("bubbles") or item.get("dialogue") or item.get("turns") or item.get("content") or item.get("bullets")
        )
        slide["bubbles"] = bubbles or content
    elif stype == "whiteboard":
        # 白板 → 带 caption 的要点页；diagram 描述写进 notes；actions 保留给 HTML SVG 重放
        wb = _normalize_whiteboard(item) or {"actions": [], "diagram": ""}
        caption = str(item.get("caption") or "").strip()
        bullets = content or [ln.strip() for ln in caption.splitlines() if ln.strip()]
        if caption and caption not in bullets and content:
            bullets = [caption] + bullets
        slide["content"] = bullets
        if wb.get("diagram"):
            notes_parts.append(f"[白板图示] {wb['diagram']}")
        slide["whiteboard"] = wb
    elif stype == "interactive":
        slide["interactive"] = _normalize_interactive(item)
        if not slide["content"] and slide["interactive"] and slide["interactive"].get("caption"):
            slide["content"] = [slide["interactive"]["caption"]]
    else:
        # slide / cover / section 等 → 要点页
        slide["type"] = "slide"
        slide["interactive"] = _normalize_interactive(item)
        if not slide["content"]:
            slide["content"] = content

    # quiz 字段可附加在任意类型上（slides 规范允许 slide 页带 quiz 备用）
    if slide["quiz"] is None:
        slide["quiz"] = _normalize_quiz(item)

    slide["notes"] = "\n".join(notes_parts)
    return slide


def normalize_slides(payload: dict) -> dict:
    """
    兼容两种入参：
    1) {title, slides:[...]}           — 标准 slides JSON
    2) {title, session_scenes|scenes}  — classroom scenes（slide/discussion/quiz/whiteboard/interactive/roundtable）
    亦支持 {session_id} 从 classroom_sessions 表读取 scenes。
    返回 {"title": str, "slides": [规范化幻灯片]}。
    """
    payload = payload if isinstance(payload, dict) else {}
    title = str(payload.get("title") or "未命名课件").strip()

    raw_list = payload.get("slides")
    if not isinstance(raw_list, list) or not raw_list:
        raw_list = payload.get("session_scenes") or payload.get("scenes")

    if (not isinstance(raw_list, list) or not raw_list) and payload.get("session_id"):
        raw_list = _load_session_scenes(payload.get("session_id"))

    if not isinstance(raw_list, list):
        raw_list = []

    slides = [normalize_item(it) for it in raw_list if it is not None]
    slides = [s for s in slides if s["title"] or s["content"] or s["quiz"] or s["bubbles"]]
    return {"title": title, "slides": slides}


def _load_session_scenes(session_id: Any) -> list:
    """从 classroom_sessions.scenes（LONGTEXT JSON，ai_agents 库）读取场景列表。"""
    try:
        from data import dbapi

        conn = dbapi.connect(database="ai_agents")
        try:
            row = conn.execute(
                "SELECT scenes, title FROM classroom_sessions WHERE id = ?",
                (int(session_id),),
            ).fetchone()
        finally:
            conn.close()
        if not row:
            return []
        scenes_raw = row[0]
        if not scenes_raw:
            return []
        data = json.loads(scenes_raw) if isinstance(scenes_raw, str) else scenes_raw
        if isinstance(data, dict):
            return data.get("scenes") or data.get("slides") or []
        return data if isinstance(data, list) else []
    except Exception as e:
        warning(f"读取 classroom 会话场景失败 session_id={session_id}: {e}")
        return []


# ==================== 导出记录（ai_resources.courseware_exports） ====================

_DDL = """
CREATE TABLE IF NOT EXISTS courseware_exports (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT,
    title VARCHAR(512),
    format VARCHAR(32) NOT NULL,
    file_path VARCHAR(1024),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_courseware_exports_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
"""


class CoursewareExportService:
    """课件导出（PPTX / 离线 HTML / MP4）"""

    def __init__(self, export_dir: str = EXPORT_DIR):
        self.export_dir = export_dir
        os.makedirs(self.export_dir, exist_ok=True)

    # ---------- 数据库 ----------

    def _ensure_table(self) -> None:
        conn = None
        try:
            from data import dbapi

            conn = dbapi.connect(database="ai_resources")
            conn.execute(_DDL)
            conn.commit()
        except Exception as e:
            warning(f"courseware_exports 建表失败: {e}")
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    def save_export_record(self, user_id: int, title: str, fmt: str, file_path: str) -> int | None:
        self._ensure_table()
        conn = None
        try:
            from data import dbapi

            conn = dbapi.connect(database="ai_resources")
            cur = conn.execute(
                "INSERT INTO courseware_exports (user_id, title, format, file_path) VALUES (?, ?, ?, ?)",
                (user_id, title, fmt, file_path),
            )
            conn.commit()
            export_id = getattr(cur, "lastrowid", None)
            if not export_id:
                row = conn.execute("SELECT MAX(id) FROM courseware_exports").fetchone()
                export_id = row[0] if row else None
            return int(export_id) if export_id else None
        except Exception as e:
            warning(f"courseware_exports 写入失败: {e}")
            return None
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    def list_export_records(self, user_id: int) -> list[dict]:
        self._ensure_table()
        conn = None
        try:
            from data import dbapi

            conn = dbapi.connect(database="ai_resources")
            rows = conn.execute(
                "SELECT id, user_id, title, format, file_path, created_at FROM courseware_exports "
                "WHERE user_id = ? ORDER BY id DESC LIMIT 100",
                (user_id,),
            ).fetchall()
            out = []
            for r in rows:
                out.append({
                    "id": r[0], "user_id": r[1], "title": r[2],
                    "format": r[3], "file_path": r[4],
                    "created_at": str(r[5]) if r[5] is not None else "",
                    "download_url": f"/api/courseware/{r[0]}/download?format={r[3]}",
                })
            return out
        except Exception as e:
            warning(f"courseware_exports 查询失败: {e}")
            return []
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    def get_export_record(self, export_id: int) -> dict | None:
        self._ensure_table()
        conn = None
        try:
            from data import dbapi

            conn = dbapi.connect(database="ai_resources")
            row = conn.execute(
                "SELECT id, user_id, title, format, file_path, created_at FROM courseware_exports WHERE id = ?",
                (int(export_id),),
            ).fetchone()
            if not row:
                return None
            return {
                "id": row[0], "user_id": row[1], "title": row[2],
                "format": row[3], "file_path": row[4],
                "created_at": str(row[5]) if row[5] is not None else "",
            }
        except Exception as e:
            warning(f"courseware_exports 单条查询失败: {e}")
            return None
        finally:
            if conn:
                try:
                    conn.close()
                except Exception:
                    pass

    # ==================== PPTX ====================

    def export_pptx(self, title: str, slides: list[dict], student_version: bool = False,
                    style: str = "amber") -> dict:
        """
        生成 PPTX：封面 + 要点页 + 测验页 + 讨论页。
        教师版（默认）：答案与解析写入 speaker notes；
        学生版（student_version=True）：答案隐藏。
        输出 exports/{title}_课件.pptx
        """
        try:
            from pptx import Presentation
            from pptx.dml.color import RGBColor
            from pptx.enum.shapes import MSO_SHAPE
            from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
            from pptx.oxml.ns import qn
            from pptx.util import Inches, Pt
        except Exception as e:
            error(f"python-pptx 不可用: {e}")
            return {"success": False, "message": f"python-pptx 不可用: {e}"}

        if not slides:
            return {"success": False, "message": "幻灯片内容为空"}

        def rgb(hex_str: str) -> "RGBColor":
            return RGBColor.from_string(hex_str)

        def set_font(run, font_name=CJK_FONT):
            run.font.name = font_name
            rPr = run._r.get_or_add_rPr()
            successors = {
                "a:ea": ("a:cs", "a:sym", "a:hlinkClick", "a:hlinkMouseOver", "a:rtl", "a:extLst"),
                "a:cs": ("a:sym", "a:hlinkClick", "a:hlinkMouseOver", "a:rtl", "a:extLst"),
            }
            for tag in ("a:ea", "a:cs"):
                el = rPr.find(qn(tag))
                if el is None:
                    el = rPr.makeelement(qn(tag), {})
                    rPr.insert_element_before(el, *successors[tag])
                el.set("typeface", font_name)

        def add_rect(slide, left, top, width, height, color_hex):
            shp = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(left), Inches(top),
                                         Inches(width), Inches(height))
            shp.fill.solid()
            shp.fill.fore_color.rgb = rgb(color_hex)
            shp.line.fill.background()
            shp.shadow.inherit = False
            return shp

        def add_text(slide, left, top, width, height, text, size=18, bold=False,
                     color_hex=None, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP):
            box = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
            tf = box.text_frame
            tf.word_wrap = True
            tf.vertical_anchor = anchor
            tf.text = ""
            first = True
            for line in str(text).split("\n"):
                para = tf.paragraphs[0] if first else tf.add_paragraph()
                first = False
                para.alignment = align
                run = para.add_run()
                run.text = line
                run.font.size = Pt(size)
                run.font.bold = bold
                run.font.color.rgb = rgb(color_hex or THEME["text"])
                set_font(run)
            return box

        def set_notes(slide, text):
            if not text:
                return
            try:
                slide.notes_slide.notes_text_frame.text = str(text)
            except Exception:
                pass

        prs = Presentation()
        prs.slide_width = Inches(13.333)   # 16:9
        prs.slide_height = Inches(7.5)
        blank = prs.slide_layouts[6]

        # ---- 封面 ----
        s0 = prs.slides.add_slide(blank)
        bg = s0.background.fill
        bg.solid()
        bg.fore_color.rgb = rgb(THEME["bg"])
        add_rect(s0, 0, 0, 13.333, 0.1, THEME["accent"])
        add_rect(s0, 0, 0, 0.18, 7.5, THEME["accent"])
        add_text(s0, 1.2, 2.4, 10.9, 1.4, title, size=42, bold=True,
                 color_hex=THEME["text"], align=PP_ALIGN.CENTER)
        add_text(s0, 1.2, 4.0, 10.9, 0.8, "课件导出 · " + ("学生版（答案隐藏）" if student_version else "教师版（含答案与解析）"),
                 size=20, color_hex=THEME["accent"], align=PP_ALIGN.CENTER)
        add_text(s0, 1.2, 6.6, 10.9, 0.5, datetime.now().strftime("%Y年%m月%d日"),
                 size=14, color_hex=THEME["text_dim"], align=PP_ALIGN.CENTER)

        def style_slide(slide):
            bgf = slide.background.fill
            bgf.solid()
            bgf.fore_color.rgb = rgb(THEME["bg"])
            add_rect(slide, 0, 0, 0.18, 7.5, THEME["accent"])

        def add_title_bar(slide, text):
            add_text(slide, 0.7, 0.35, 11.9, 0.95, text or "", size=28, bold=True, color_hex=THEME["text"])
            add_rect(slide, 0.7, 1.28, 2.6, 0.05, THEME["accent"])

        for item in slides:
            stype = item.get("type", "slide")
            if stype == "quiz" and item.get("quiz"):
                quiz = item["quiz"]
                s = prs.slides.add_slide(blank)
                style_slide(s)
                add_title_bar(s, item.get("title") or "随堂测验")
                q_text = f"Q. {quiz.get('question') or ''}"
                add_text(s, 0.8, 1.6, 11.6, 1.0, q_text, size=22, bold=True, color_hex=THEME["text"])
                opts = quiz.get("options") or []
                y = 2.9
                for i, opt in enumerate(opts):
                    letter = chr(ord("A") + i)
                    add_rect(s, 0.9, y, 11.4, 0.72, THEME["panel"])
                    add_text(s, 1.15, y + 0.08, 10.9, 0.56, f"{letter}. {opt}",
                             size=18, color_hex=THEME["text"])
                    y += 0.92
                notes_bits = []
                if item.get("narration"):
                    notes_bits.append(f"[讲稿] {item['narration']}")
                if item.get("notes"):
                    notes_bits.append(item["notes"])
                if not student_version:
                    idx = quiz.get("answer_index")
                    if idx is not None and opts:
                        notes_bits.append(f"[答案] {chr(ord('A') + idx)}. {opts[idx]}")
                    elif quiz.get("answer") is not None:
                        notes_bits.append(f"[答案] {quiz.get('answer')}")
                    if quiz.get("explanation"):
                        notes_bits.append(f"[解析] {quiz['explanation']}")
                set_notes(s, "\n".join(notes_bits))
            elif stype == "discussion":
                s = prs.slides.add_slide(blank)
                style_slide(s)
                add_title_bar(s, item.get("title") or "课堂讨论")
                if item.get("subtitle"):
                    add_text(s, 0.8, 1.55, 11.6, 0.6, item["subtitle"], size=16, color_hex=THEME["accent_soft"])
                bubbles = item.get("bubbles") or item.get("content") or []
                y = 2.3
                for b in bubbles[:8]:
                    add_rect(s, 0.9, y, 11.4, 0.66, THEME["panel"])
                    add_text(s, 1.15, y + 0.06, 10.9, 0.54, f"💬 {b}", size=16, color_hex=THEME["text"])
                    y += 0.82
                set_notes(s, "\n".join(x for x in [item.get("narration"), item.get("notes")] if x))
            else:
                # 要点页（含 whiteboard / interactive 规范化结果）
                s = prs.slides.add_slide(blank)
                style_slide(s)
                add_title_bar(s, item.get("title") or "")
                if item.get("subtitle"):
                    add_text(s, 0.8, 1.55, 11.6, 0.6, item["subtitle"], size=16, color_hex=THEME["accent_soft"])
                bullets = item.get("content") or []
                y = 2.35 if not item.get("subtitle") else 2.55
                for b in bullets[:10]:
                    add_rect(s, 0.95, y + 0.12, 0.14, 0.14, THEME["accent"])
                    add_text(s, 1.35, y, 11.0, 0.7, b, size=19, color_hex=THEME["text"])
                    y += 0.78
                if item.get("interactive"):
                    widget = item["interactive"]
                    add_text(s, 0.95, 6.35, 11.5, 0.6,
                             f"[互动组件] {widget.get('kind', '')} {widget.get('caption', '')}".strip(),
                             size=14, color_hex=THEME["accent_soft"])
                notes_bits = [x for x in [item.get("narration"), item.get("notes")] if x]
                set_notes(s, "\n".join(notes_bits))

        fname = _safe_filename(title, "_课件.pptx")
        fpath = os.path.join(self.export_dir, fname)
        prs.save(fpath)
        info(f"PPTX 课件导出成功: {fpath}（{'学生版' if student_version else '教师版'}）")
        return {
            "success": True,
            "file_path": fpath,
            "filename": fname,
            "message": f"PPTX 导出成功（{'学生版，答案隐藏' if student_version else '教师版，含答案与解析'}）",
        }

    # ==================== 离线 HTML ====================

    def export_html(self, title: str, slides: list[dict], with_narration: bool = True) -> dict:
        """
        生成单文件自包含离线 HTML（无外部 CDN / 网络依赖，CSS/JS 全内联）。
        - 播放器：标题+页码、左右翻页（按钮+方向键）、底部进度条
        - slide 要点动画 / quiz 交互判分 / discussion 气泡 / interactive 4 模拟器
        - whiteboard SVG 逐笔绘制重放；旁白文字面板 + TTS base64 内联音频
        输出 exports/{title}_课件.html
        """
        if not slides:
            return {"success": False, "message": "幻灯片内容为空"}

        payload_slides = []
        audio_count = 0
        for s in slides:
            item = dict(s)
            item.pop("audio_b64", None)
            if with_narration:
                narr = (s.get("narration") or s.get("notes") or "").strip()
                if narr:
                    audio = _tts(narr)
                    if audio:
                        item["audio_b64"] = base64.b64encode(audio).decode("ascii")
                        audio_count += 1
            payload_slides.append(item)

        data = {"title": title, "slides": payload_slides}
        json_str = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
        html = (
            "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n"
            "<meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
            "<title>__TITLE__ · 离线课件</title>\n"
            "<style>" + _HTML_CSS + "</style>\n</head>\n<body>\n"
            "<div id=\"app\">\n"
            "  <header><h1>__TITLE__</h1><div id=\"page-num\">1 / 1</div></header>\n"
            "  <div id=\"main\">\n"
            "    <div id=\"stage-wrap\"><div id=\"stage\"></div></div>\n"
            "    <aside id=\"narration-panel\"><h3>旁白 / 讲稿</h3>"
            "<div id=\"narration-text\"></div><div id=\"narration-audio\"></div></aside>\n"
            "  </div>\n"
            "  <footer>\n"
            "    <button class=\"nav-btn\" id=\"prev\" aria-label=\"上一页\">‹</button>\n"
            "    <div id=\"progress\"><div id=\"progress-bar\"></div></div>\n"
            "    <button class=\"nav-btn\" id=\"next\" aria-label=\"下一页\">›</button>\n"
            "  </footer>\n"
            "</div>\n"
            "<script id=\"courseware-data\" type=\"application/json\">__DATA_JSON__</script>\n"
            "<script>" + _SIM_JS + "\n" + _HTML_PLAYER_JS + "</script>\n"
            "</body>\n</html>\n"
        )
        safe_title = (title or "未命名课件").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        html = html.replace("__TITLE__", safe_title).replace("__DATA_JSON__", json_str)

        fname = _safe_filename(title, "_课件.html")
        fpath = os.path.join(self.export_dir, fname)
        with open(fpath, "w", encoding="utf-8", newline="\n") as f:
            f.write(html)
        size_kb = os.path.getsize(fpath) / 1024
        info(f"离线 HTML 课件导出成功: {fpath}（{size_kb:.0f} KB，内联音频 {audio_count} 段）")
        if size_kb >= 1024:
            warning(f"HTML 课件超过 1MB: {size_kb:.0f} KB")
        return {
            "success": True,
            "file_path": fpath,
            "filename": fname,
            "message": f"离线 HTML 导出成功（单文件 {size_kb:.0f} KB，内联音频 {audio_count} 段）",
        }

    # ==================== MP4 ====================

    @staticmethod
    def _detect_cjk_font() -> tuple[str | None, bool]:
        """探测中文字体，返回 (路径, 是否粗体可用)。"""
        candidates = [
            ("C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/msyhbd.ttc"),
            ("C:/Windows/Fonts/simhei.ttf", None),
            ("C:/Windows/Fonts/msyh.ttf", None),
            (os.path.expanduser("~/AppData/Local/Microsoft/Windows/Fonts/msyh.ttc"), None),
        ]
        for regular, bold in candidates:
            if regular and os.path.isfile(regular):
                return regular, bool(bold and os.path.isfile(bold))
        return None, False

    @staticmethod
    def _estimate_audio_seconds(path: str) -> float:
        """音频时长：优先 ffprobe，其次 WAV 头 / MP3 码率估算。"""
        ffprobe = _find_ffprobe()
        if ffprobe:
            try:
                out = subprocess.run(
                    [ffprobe, "-v", "error", "-show_entries", "format=duration",
                     "-of", "default=noprint_wrappers=1:nokey=1", path],
                    capture_output=True, text=True, timeout=20,
                )
                if out.returncode == 0 and out.stdout.strip():
                    return max(0.5, float(out.stdout.strip()))
            except Exception:
                pass
        try:
            if path.lower().endswith(".wav"):
                with wave.open(path, "rb") as wf:
                    frames = wf.getnframes()
                    rate = wf.getframerate() or 1
                    return max(0.5, frames / float(rate))
        except Exception:
            pass
        try:
            size = os.path.getsize(path)
            # mp3 约 128kbps 估算
            return max(0.5, size * 8 / 128000.0)
        except Exception:
            return 5.0

    @staticmethod
    def _write_silent_wav(path: str, seconds: float, rate: int = 16000) -> None:
        n = max(1, int(seconds * rate))
        with wave.open(path, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(rate)
            wf.writeframes(b"\x00\x00" * n)

    def _render_frame(self, slide: dict, index: int, total: int, title: str,
                      student_version: bool = False):
        """Pillow 渲染 1920x1080 单帧（深底 + 琥珀橙竖条 + 标题 + 要点排版）。"""
        from PIL import Image, ImageDraw, ImageFont

        w, h = 1920, 1080
        img = Image.new("RGB", (w, h), "#" + THEME["bg"])
        draw = ImageDraw.Draw(img)

        font_path, bold_path = self._detect_cjk_font()
        if not font_path:
            warning("未找到中文字体（msyh.ttc/simhei.ttf），帧内中文可能无法渲染")

        def fnt(size: int, bold: bool = False):
            path = (bold_path if (bold and bold_path) else font_path) if font_path else None
            if path:
                try:
                    return ImageFont.truetype(path, size)
                except Exception:
                    pass
            try:
                return ImageFont.load_default()
            except Exception:
                return None

        f_title = fnt(64, True) or fnt(64)
        f_body = fnt(42) or fnt(42, True)
        f_small = fnt(30)
        f_page = fnt(30)

        # 左侧琥珀橙竖条
        draw.rectangle([0, 0, 22, h], fill="#" + THEME["accent"])
        # 顶部 deck 标题
        draw.text((110, 42), title, font=f_small, fill="#" + THEME["text_dim"])

        def wrap(text: str, font, max_w: int) -> list[str]:
            lines, cur = [], ""
            for ch in str(text):
                trial = cur + ch
                try:
                    too_wide = font.getlength(trial) > max_w
                except Exception:
                    too_wide = len(trial) * (getattr(font, "size", 20) * 0.6) > max_w
                if too_wide and cur:
                    lines.append(cur)
                    cur = ch
                else:
                    cur = trial
            if cur:
                lines.append(cur)
            return lines

        y = 120
        stype = slide.get("type", "slide")
        title_text = slide.get("title") or ""
        for ln in wrap(title_text, f_title, 1660)[:2]:
            draw.text((110, y), ln, font=f_title, fill="#" + THEME["text"])
            y += 82
        draw.rectangle([110, y + 6, 370, y + 14], fill="#" + THEME["accent"])
        y += 60

        if stype == "quiz" and slide.get("quiz"):
            quiz = slide["quiz"]
            for ln in wrap("Q. " + (quiz.get("question") or ""), f_body, 1660)[:4]:
                draw.text((110, y), ln, font=f_body, fill="#" + THEME["text"])
                y += 62
            y += 18
            for i, opt in enumerate(quiz.get("options") or []):
                letter = chr(ord("A") + i)
                for ln in wrap(f"{letter}. {opt}", f_body, 1620)[:2]:
                    draw.text((150, y), ln, font=f_body, fill="#" + THEME["text"])
                    y += 58
                y += 12
            if not student_version:
                idx = quiz.get("answer_index")
                ans_line = ""
                if idx is not None and quiz.get("options") and 0 <= idx < len(quiz["options"]):
                    ans_line = f"答案：{chr(ord('A') + idx)}. {quiz['options'][idx]}"
                elif quiz.get("answer") is not None:
                    ans_line = f"答案：{quiz.get('answer')}"
                if ans_line:
                    y += 14
                    for ln in wrap(ans_line, f_small, 1660)[:2]:
                        draw.text((110, y), ln, font=f_small, fill="#" + THEME["accent"])
                        y += 46
                if quiz.get("explanation"):
                    for ln in wrap("解析：" + str(quiz["explanation"]), f_small, 1660)[:4]:
                        draw.text((110, y), ln, font=f_small, fill="#" + THEME["accent_soft"])
                        y += 46
        elif stype == "discussion":
            for b in (slide.get("bubbles") or slide.get("content") or [])[:8]:
                for ln in wrap("● " + b, f_body, 1600)[:2]:
                    draw.text((130, y), ln, font=f_body, fill="#" + THEME["text"])
                    y += 58
                y += 16
        else:
            bullets = slide.get("content") or []
            for b in bullets[:10]:
                draw.rectangle([118, y + 22, 142, y + 46], fill="#" + THEME["accent"])
                for ln in wrap(b, f_body, 1560)[:3]:
                    draw.text((175, y), ln, font=f_body, fill="#" + THEME["text"])
                    y += 58
                y += 18
            if slide.get("interactive"):
                widget = slide["interactive"]
                draw.text((110, min(y + 10, 940)),
                          f"[互动组件] {widget.get('kind', '')} {widget.get('caption', '')}".strip(),
                          font=f_small, fill="#" + THEME["accent_soft"])

        page_label = f"{index + 1} / {total}"
        try:
            pw = f_page.getlength(page_label) if f_page else 90
        except Exception:
            pw = 90
        draw.text((w - 120 - pw, h - 70), page_label, font=f_page, fill="#" + THEME["text_dim"])
        return img

    def export_mp4(self, title: str, slides: list[dict], with_narration: bool = True,
                   student_version: bool = False) -> dict:
        """
        MP4 导出：Pillow 帧 + TTS 配音 + ffmpeg 合成（-movflags +faststart）。
        ffmpeg 缺失时降级：PNG 帧 + 音频打包 ZIP，success=False 但提供降级产物。
        输出 exports/{title}.mp4 或 exports/{title}_frames.zip
        """
        try:
            from PIL import Image  # noqa: F401
        except Exception as e:
            return {"success": False, "message": f"Pillow 不可用: {e}"}
        if not slides:
            return {"success": False, "message": "幻灯片内容为空"}

        workdir = os.path.join(self.export_dir, f"_frames_{datetime.now().strftime('%Y%m%d_%H%M%S')}")
        os.makedirs(workdir, exist_ok=True)
        total = len(slides)
        frame_files: list[str] = []
        audio_files: list[str] = []
        durations: list[float] = []

        try:
            for i, s in enumerate(slides):
                img = self._render_frame(s, i, total, title, student_version=student_version)
                frame_name = f"{i:03d}.png"
                img.save(os.path.join(workdir, frame_name))
                frame_files.append(frame_name)

                audio_name = ""
                narr = (s.get("narration") or s.get("notes") or "").strip() if with_narration else ""
                audio_bytes = _tts(narr) if narr else None
                if audio_bytes:
                    audio_name = f"{i:03d}.mp3"
                    with open(os.path.join(workdir, audio_name), "wb") as f:
                        f.write(audio_bytes)
                    dur = self._estimate_audio_seconds(os.path.join(workdir, audio_name))
                else:
                    audio_name = f"{i:03d}_silent.wav"
                    dur = 5.0
                    self._write_silent_wav(os.path.join(workdir, audio_name), dur)
                audio_files.append(audio_name)
                durations.append(dur)

            ffmpeg = _find_ffmpeg()
            safe = _safe_filename(title)

            if not ffmpeg:
                # 降级：PNG 帧 + 音频 → ZIP
                zip_name = f"{safe}_frames.zip"
                zip_path = os.path.join(self.export_dir, zip_name)
                with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
                    for fn in frame_files + audio_files:
                        zf.write(os.path.join(workdir, fn), fn)
                    zf.writestr(
                        "manifest.txt",
                        "每页一行：<帧文件> <音频文件> <时长秒>\n"
                        + "\n".join(f"{frame_files[i]} {audio_files[i]} {durations[i]:.2f}" for i in range(total))
                        + f"\n\n提示：{FFMPEG_INSTALL_HINT}\n",
                    )
                warning(f"MP4 降级为帧包: {zip_path}")
                return {
                    "success": False,
                    "message": FFMPEG_INSTALL_HINT,
                    "file_path": zip_path,
                    "filename": zip_name,
                    "degraded": True,
                    "frame_count": total,
                }

            # ffmpeg 合成：图片按时长 + 逐页音频 concat
            img_list = os.path.join(workdir, "images.txt")
            with open(img_list, "w", encoding="utf-8") as f:
                for i in range(total):
                    f.write(f"file '{frame_files[i]}'\n")
                    f.write(f"duration {durations[i]:.3f}\n")
                f.write(f"file '{frame_files[-1]}'\n")  # concat demuxer 需重复末帧

            aud_list = os.path.join(workdir, "audio.txt")
            with open(aud_list, "w", encoding="utf-8") as f:
                for name in audio_files:
                    f.write(f"file '{name}'\n")

            mp4_name = f"{safe}.mp4"
            mp4_path = os.path.join(self.export_dir, mp4_name)
            # ffmpeg（MinGW 构建）在 Windows 上按系统代码页解析输出路径，
            # 中文文件名会变成乱码导致 No such file or directory；
            # 先写 ASCII 临时名，成功后再改名成对外可见的中文名。
            tmp_out = "output_tmp.mp4"
            cmd = [
                ffmpeg, "-y",
                "-f", "concat", "-safe", "0", "-i", "images.txt",
                "-f", "concat", "-safe", "0", "-i", "audio.txt",
                "-c:v", "libx264", "-preset", "medium", "-crf", "23",
                "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "160k",
                "-shortest",
                "-movflags", "+faststart",
                tmp_out,
            ]
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600, cwd=workdir)
            tmp_path = os.path.join(workdir, tmp_out)
            if proc.returncode != 0 or not os.path.isfile(tmp_path):
                error(f"ffmpeg 合成失败: {(proc.stderr or '')[-400:]}")
                return {"success": False, "message": f"ffmpeg 合成失败: {(proc.stderr or '')[-200:]}"}
            os.replace(tmp_path, mp4_path)

            info(f"MP4 课件导出成功: {mp4_path}")
            return {
                "success": True,
                "file_path": mp4_path,
                "filename": mp4_name,
                "message": f"MP4 导出成功（{total} 页，faststart）",
                "degraded": False,
                "frame_count": total,
            }
        finally:
            shutil.rmtree(workdir, ignore_errors=True)

    # ==================== 统一入口 ====================

    def export(self, payload: dict, user_id: int = 0) -> dict:
        """
        统一导出入口。
        payload: {slides | session_scenes | session_id, title, format: pptx|html|mp4,
                  style?, with_narration?, student_version?}
        返回: {success, message, export_id, file_path, download_url, ...}
        """
        payload = payload if isinstance(payload, dict) else {}
        doc = normalize_slides(payload)
        title = doc["title"]
        slides = doc["slides"]
        fmt = str(payload.get("format") or "pptx").strip().lower()
        with_narration = bool(payload.get("with_narration", True))
        student_version = bool(payload.get("student_version", False))
        style = str(payload.get("style") or "amber")

        if not slides:
            return {"success": False, "message": "幻灯片内容为空（slides/session_scenes 均未提供有效内容）"}
        if fmt not in ("pptx", "html", "mp4"):
            return {"success": False, "message": f"不支持的导出格式: {fmt}（可选 pptx/html/mp4）"}

        if fmt == "pptx":
            result = self.export_pptx(title, slides, student_version=student_version, style=style)
        elif fmt == "html":
            result = self.export_html(title, slides, with_narration=with_narration)
        else:
            result = self.export_mp4(title, slides, with_narration=with_narration,
                                     student_version=student_version)

        file_path = result.get("file_path") or ""
        export_id = self.save_export_record(user_id, title, fmt, file_path) if file_path else None
        out = dict(result)
        out["export_id"] = export_id
        out["title"] = title
        out["format"] = fmt
        out["download_url"] = f"/api/courseware/{export_id}/download?format={fmt}" if export_id else ""
        return out


courseware_export_service = CoursewareExportService()

