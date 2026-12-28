// The sound of the reef: Julia's underwater ambience and bubbles, small electronic voices for the animals, real whale song at the end.
// const sound = reefSound(audioContext, output);  await sound.load(name => arrayBuffer);  sound.start();
// each frame: sound.frame({place, eye})   an animal: sound.animal('Octopus', pan)
// Whale song: NOAA / U.S. Navy SanctSound, https://doi.org/10.25921/saca-sp25 (free to use)
(() => {
// The voices use the notes of D major pentatonic (D E F# A B), so any two that overlap still fit together.
const SEMI = {C:0,'C#':1,D:2,'D#':3,E:4,F:5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
const hz = n => { const m = n.match(/^([A-G]#?)(\d)$/); return 440 * 2 ** ((SEMI[m[1]] + (+m[2] + 1) * 12 - 69) / 12); };
const noises = new WeakMap();
const noise = c => {
  if (!noises.has(c)) { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; noises.set(c, b); }
  return noises.get(c);
};
// shared ending of every tone: an optional flutter, then an optional move from left to right
const finish = (c, amp, out, s, stop, trem, pan) => {
  let last = amp;
  if (trem) { const tg = c.createGain(), w = c.createOscillator(), k = c.createGain(); tg.gain.value = 1 - trem[1] / 2; w.frequency.setValueAtTime(trem[0], s); if (trem[2]) w.frequency.linearRampToValueAtTime(trem[2], stop); k.gain.value = trem[1] / 2; w.connect(k).connect(tg.gain); w.start(s); w.stop(stop); last.connect(tg); last = tg; }
  if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); pan.forEach(([pt, v], i) => i ? p.pan.linearRampToValueAtTime(v, s + pt) : p.pan.setValueAtTime(v, s)); last.connect(p); last = p; }
  last.connect(out);
};
// moving water. f: [[time, Hz], ...] is where it sits and how it moves
const air = (c, out, t0, { t = 0, f, d = .1, a = .05, r = .2, g = .3, q = 1.2, trem, pan }) => {
  const s = t0 + t, e = s + Math.max(a, d), stop = e + r + .1, n = c.createBufferSource(), bp = c.createBiquadFilter(), amp = c.createGain();
  n.buffer = noise(c); n.loop = true; bp.type = 'bandpass'; bp.Q.value = q;
  f.forEach(([ft, h], i) => i ? bp.frequency.exponentialRampToValueAtTime(h, s + ft) : bp.frequency.setValueAtTime(h, s));
  amp.gain.setValueAtTime(0, s); amp.gain.linearRampToValueAtTime(g, s + a); amp.gain.setValueAtTime(g, e); amp.gain.setTargetAtTime(0, e, r / 4);
  n.connect(bp).connect(amp); finish(c, amp, out, s, stop, trem, pan); n.start(s, Math.random()); n.stop(stop);
};
// one tone. p: pitch, or [[time, pitch], ...] to glide; d: length; a/r: fade in and out; g: loudness; fm: [ratio, depth] for glass and metal
const voice = (c, out, t0, o) => {
  if (o.f) return air(c, out, t0, o);
  const { t = 0, p, d = .5, r = .2, g = .3, type = 'sine', cut = 0, cutTo = 0, q = .7, vib, trem, sub = 0, detune = 0, pluck = false, fm, pan } = o;
  const s = t0 + t, e = s + d, amp = c.createGain(), path = Array.isArray(p) ? p : [[0, p]], a = Math.max(o.a ?? .01, pluck ? .012 : .05);
  amp.gain.setValueAtTime(0, s); amp.gain.linearRampToValueAtTime(g, s + a);
  if (pluck) amp.gain.exponentialRampToValueAtTime(g * .001, Math.max(e, s + a) + r);
  else { amp.gain.setValueAtTime(g, Math.max(s + a, e)); amp.gain.setTargetAtTime(0, Math.max(s + a, e), r / 4); }
  const stop = Math.max(e, s + a) + r + .15;
  let node = amp;
  if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q; f.frequency.setValueAtTime(cut, s); if (cutTo) f.frequency.exponentialRampToValueAtTime(cutTo, s + Math.max(d, .05)); f.connect(amp); node = f; }
  const osc = (mult, lvl, ty, det) => {
    const x = c.createOscillator(), l = c.createGain(); x.type = ty; x.detune.value = det; l.gain.value = lvl;
    path.forEach(([pt, n], i) => { const v = (typeof n === 'number' ? n : hz(n)) * mult; i ? x.frequency.exponentialRampToValueAtTime(v, s + pt) : x.frequency.setValueAtTime(v, s); });
    if (vib) { const w = c.createOscillator(), k = c.createGain(); w.frequency.value = vib[0]; k.gain.value = vib[1]; w.connect(k).connect(x.detune); w.start(s); w.stop(stop); }
    if (fm) { const w = c.createOscillator(), k = c.createGain(), v = typeof path[0][1] === 'number' ? path[0][1] : hz(path[0][1]); w.frequency.value = v * fm[0]; k.gain.setValueAtTime(v * fm[1], s); k.gain.exponentialRampToValueAtTime(v * fm[1] * .02 + .01, stop); w.connect(k).connect(x.frequency); w.start(s); w.stop(stop); }
    x.connect(l).connect(node); x.start(s); x.stop(stop);
  };
  osc(1, 1, type, 0); if (detune) osc(1, .7, type, detune); if (sub) osc(.5, sub, 'sine', 0);
  finish(c, amp, out, s, stop, trem, pan);
};
const run = (notes, step, fn) => notes.forEach((n, i) => fn(n, i * step, i));
const at = (x, y) => y === undefined ? [[0, x]] : [[0, x], [1.4, y]];
// a bubble: a very short tone that slides up as it rises
const bub = (v, t, p, g = .3, pan = 0, d = .05) => { const f = typeof p === 'number' ? p : hz(p); v({ t, p: [[0, f], [d + .04, f * 1.7]], d, r: .07, g, pluck: true, pan: at(pan) }); };
const glass = (v, t, p, g = .22, d = .6, pan = 0) => v({ t, p, d, r: .6, g, pluck: true, fm: [2.76, .9], pan: at(pan) });
const tick = (v, t, p, g = .3, pan = 0) => v({ t, p, d: .012, r: .05, g, type: 'square', cut: 1900, q: 4, pluck: true, pan: at(pan) });

const VOICES = {
  // swimmers
  'Angelfish': v => { v({ p: [[0,'A4'],[.5,'B4']], d: .6, a: .2, r: .7, g: .3, type: 'triangle', cut: 1500, pan: at(-.4) }); v({ t: .55, p: [[0,'D5'],[.5,'E5']], d: .5, a: .2, r: .9, g: .2, type: 'triangle', cut: 1500, pan: at(.4) }); },
  'Blue tang': v => run(['D5','E5','D5','A5'], .13, (n, t, i) => v({ t: t + (i > 2 ? .1 : 0), p: n, d: .07, r: i > 2 ? .7 : .12, g: .3, pluck: true, type: 'triangle', cut: 2200, pan: at(-.3 + i * .2) })),
  'Clownfish': v => [[0,'A4','D5'],[.15,'A4','D5'],[.42,'D5','F#5'],[.57,'D5','A4']].forEach(([t, x, y], i) => v({ t, p: [[0, x], [.08, y]], d: .08, g: .36, r: .1, type: 'triangle', cut: 1800, pan: at(i % 2 ? .3 : -.3) })),
  'Dolphin': v => { v({ p: [[0,'D5'],[.28,'B5'],[.42,'A5']], d: .4, a: .06, r: .15, g: .25, vib: [11, 25] }); v({ t: .55, p: [[0,'A5'],[.12,'E5'],[.42,'D6']], d: .4, a: .05, r: .3, g: .22, pan: at(-.3, .5) }); for (let i = 0, t = 1.05; i < 11; i++) { tick(v, t, 'D6', .12 - i * .008, .5 - i * .07); t += .07 - i * .004; } },
  'Pufferfish': v => { v({ p: [[0,'D3'],[.75,'A3']], d: .75, a: .5, r: .1, g: .42, type: 'sawtooth', cut: 260, cutTo: 1300, q: 3 }); [0,.07,.13,.18,.22,.26,.29].forEach((t, i) => bub(v, .92 + t, 700 - i * 60, .3 - i * .03, (i % 2 ? .4 : -.4))); },
  'Lionfish': v => run(['D4','F#4','A4','B4','D5','F#5'], .085, (n, t, i) => v({ t, p: n, d: 1.3 - i * .12, r: .8, g: .19, pluck: true, type: 'sawtooth', cut: 1700, cutTo: 350, pan: at((i - 2.5) * .3) })),
  'Sea turtle': v => { [0, 1.15].forEach((t, i) => { v({ t, f: [[0,180],[.45,520],[1,170]], d: .5, a: .42, r: .5, g: .55, pan: at(i ? .4 : -.4, i ? -.1 : .1) }); v({ t: t + .1, p: i ? 'D3' : 'A3', d: .5, a: .3, r: .8, g: .3, sub: .4, type: 'triangle', cut: 700 }); }); },
  'Betta': v => { v({ p: [[0,'F#4'],[.35,'A4'],[.7,'E4'],[1.2,'F#4']], d: 1.25, a: .2, r: .8, g: .28, type: 'triangle', cut: 1500, vib: [4.5, 16], pan: at(-.6, .6) }); v({ t: .3, p: [[0,'D5'],[.5,'E5'],[1,'D5']], d: 1, a: .3, r: .8, g: .1, pan: at(.5, -.5) }); },
  'Stingray': v => v({ p: [[0,'D3'],[.7,'A3'],[1.5,'B2']], d: 1.4, a: .6, r: .8, g: .4, type: 'sawtooth', detune: 9, cut: 330, cutTo: 700, sub: .4, pan: at(-.9, .9) }),
  'Eel': v => { v({ p: [[0,'A2'],[.25,'D3'],[.5,'B2'],[.8,'E3'],[1.1,'D3']], d: 1.1, a: .1, r: .3, g: .33, type: 'sawtooth', cut: 800, q: 7, trem: [24, .6, 34], pan: at(.6, -.6) }); [1.25, 1.33, 1.38].forEach((t, i) => tick(v, t, 'B5', .2 - i * .05, -.6)); },
  'Seal': v => [[0,'D4','A3'],[.3,'D4','A3'],[.68,'E4','F#4']].forEach(([t, x, y], i) => v({ t, p: [[0, x], [.16, y]], d: i > 1 ? .4 : .13, a: .03, r: i > 1 ? .5 : .1, g: .32, type: 'sawtooth', cut: 1100, cutTo: 500, q: 5, vib: [7, i > 1 ? 30 : 0] })),
  'Butterflyfish': v => run(['A5','F#5','B5','A5','D6'], .17, (n, t, i) => glass(v, t + (i % 2) * .05, n, .2, .3, i % 2 ? .6 : -.6)),
  'Narwhal': v => { v({ p: 'D4', d: .9, a: .3, r: 1, g: .22, type: 'triangle', cut: 900 }); [['D6',0],['A6',.12],['E6',.5]].forEach(([n, t], i) => glass(v, t + .25, n, .16 - i * .03, 1.1, .2 + i * .25)); },
  'Hammerhead shark': v => { [0, .34].forEach(t => v({ t, p: [[0,'D3'],[.07,'D2']], d: .2, r: .35, g: .6, pluck: true })); [0, .34].forEach(t => v({ t, p: 'A3', d: .04, r: .5, g: .16, type: 'square', cut: 700, q: 6, pluck: true })); v({ t: .75, p: [[0,'E2'],[.8,'D2']], d: .8, a: .3, r: .8, g: .3, type: 'sawtooth', cut: 420 }); },
  'Shark': v => run([['D2',0],['D#2',.62],['D2',1.05],['D#2',1.4]], 0, ([n, t], _, i) => v({ t, p: n, d: .2, a: .03, r: .3, g: .34 + i * .04, type: 'sawtooth', cut: 420 + i * 120, q: 2, sub: .3, detune: 8 })),
  'Anglerfish': v => { v({ p: 'D2', d: 1.5, a: .7, r: .9, g: .34, type: 'sawtooth', cut: 200, cutTo: 480, detune: 11 }); glass(v, .55, 'F#5', .2, 1.2, .3); glass(v, 1.15, 'F#5', .12, 1.2, .3); },
  // drifters
  'Jellyfish': v => [0, .8, 1.6].forEach((t, i) => { v({ t, p: [[0, ['A4','B4','F#4'][i]], [.5, ['F#4','A4','D4'][i]]], d: .3, a: .22, r: .8, g: .3 - i * .05, pan: at(-.4 + i * .4) }); v({ t, f: [[0,300],[.3,700],[.7,280]], d: .25, a: .2, r: .4, g: .16 }); }),
  'Seahorse': v => run(['F#5','E5','D5','B4','D5'], .16, (n, t, i) => v({ t: t * (1 + i * .06), p: n, d: .1, r: .3, g: .28, pluck: true, fm: [1, .5], pan: at(i % 2 ? .25 : -.25) })),
  'Leafy seadragon': v => ['D4','A4','E5','B5','F#5','A5'].forEach((n, i) => v({ t: i * .14, p: n, d: .7, a: .3, r: .9, g: .15, type: 'triangle', cut: 1700, trem: [5 + i, .5], pan: at(Math.sin(i * 2) * .7) })),
  'Octopus': v => [0,.11,.2,.36,.44,.6,.74,.94].forEach((t, i) => bub(v, t, ['D4','A3','E4','B3','F#4','D4','A4','D3'][i], .36, Math.sin(i * 2.3) * .8, i === 7 ? .16 : .06)),
  'Squid': v => { v({ f: [[0,900],[.35,260]], d: .06, a: .03, r: .5, g: .5, pan: at(-.7, 1) }); v({ p: [[0,'D3'],[.18,'D5'],[.5,'A4']], d: .4, a: .03, r: .4, g: .26, type: 'triangle', cut: 1500, pan: at(-.7, 1) }); v({ t: .7, p: [[0,'A3'],[.14,'E5']], d: .16, a: .03, r: .5, g: .13, type: 'triangle', cut: 1500, pan: at(.8) }); },
  // on the ground
  'Crab': v => [0,.09,.18,.36,.45,.54,.8].forEach((t, i) => tick(v, t, i % 3 ? 'D5' : 'A5', i > 5 ? .34 : .24, -.6 + i * .2)),
  'Hermit crab': v => { [0, .3, .42].forEach((t, i) => v({ t, p: [[0, i ? 'A4' : 'D4'], [.04, i ? 'D4' : 'A3']], d: .04, r: .1, g: .42, pluck: true, pan: at(-.2 + i * .2) })); v({ t: .75, p: [[0,'D4'],[.3,'D3']], d: .22, a: .06, r: .2, g: .24, type: 'triangle', cut: 900, cutTo: 250 }); v({ t: 1.02, p: 'D3', d: .05, r: .2, g: .5, pluck: true }); },
  'Lobster': v => run(['D3','D3','F#3','D3','A3'], .19, (n, t, i) => { v({ t, p: n, d: .1, r: .15, g: .34, type: 'square', cut: 800, q: 4, pluck: true, pan: at(i % 2 ? .4 : -.4) }); tick(v, t + .09, 'B5', .08, i % 2 ? -.4 : .4); }),
  'Shrimp': v => { [0,.06,.15,.27].forEach((t, i) => tick(v, t, ['B5','D6','B5','F#6'][i], .22, .3 - i * .2)); v({ t: .5, p: [[0,'F#6'],[.05,'D4']], d: .03, r: .12, g: .5, pluck: true }); bub(v, .62, 520, .2, -.2); bub(v, .7, 700, .13, -.3); },
  'Sea slug': v => v({ p: [[0,'D3'],[.5,'E3'],[.9,'D3'],[1.6,'F#3']], d: 1.6, a: .4, r: .6, g: .36, type: 'triangle', cut: 520, q: 5, vib: [2.2, 60], pan: at(-.3, .3) }),
  'Clam with a pearl': v => { v({ p: [[0,'A2'],[.5,'D3']], d: .4, a: .25, r: .2, g: .42, type: 'sawtooth', cut: 240, cutTo: 700, q: 5 }); glass(v, .62, 'D6', .26, 1.6, 0); glass(v, .74, 'A5', .12, 1.4, .3); v({ t: 1.75, p: [[0,'D3'],[.08,'A2']], d: .08, r: .15, g: .4, pluck: true }); },
  // the end: no melody of its own, only a warm chord that opens under the real whale song
  'Mama and Papa Whale': v => { run(['D2','A2','D3','F#3','A3','E4'], .3, (n, t, i) => v({ t, p: n, d: 6.5 - t, a: .8, r: 5, g: .3 - i * .035, type: 'triangle', cut: 900, detune: 5, trem: [.35 + i * .07, .3], pan: at((i % 2 ? .13 : -.13) * i) })); glass(v, 3.1, 'D5', .06, 3, -.3); glass(v, 3.9, 'A5', .045, 3, .3); },
};
// every animal at the same gentle level (measured), a little above the water
const TRIM = /*TRIM*/{"Angelfish": 0.307, "Blue tang": 0.743, "Clownfish": 0.444, "Dolphin": 0.222, "Pufferfish": 0.213, "Lionfish": 0.449, "Sea turtle": 0.198, "Betta": 0.284, "Stingray": 0.184, "Eel": 0.423, "Seal": 0.229, "Butterflyfish": 0.498, "Narwhal": 0.246, "Hammerhead shark": 0.269, "Shark": 0.164, "Anglerfish": 0.276, "Jellyfish": 0.376, "Seahorse": 0.664, "Leafy seadragon": 0.391, "Octopus": 0.686, "Squid": 0.363, "Crab": 0.828, "Hermit crab": 0.295, "Lobster": 0.536, "Shrimp": 0.498, "Sea slug": 0.261, "Clam with a pearl": 0.246, "Mama and Papa Whale": 0.147}/*END*/;

// the space around the voices: long and dark, like a sound carried through water
const hall = c => {
  const n = Math.floor(c.sampleRate * 2.6), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const k = i / n; y += (Math.random() * 2 - 1 - y) * (.3 - .25 * k); x[i] = y * (1 - k) ** 4 * Math.min(1, i / 900); } }
  return b;
};
const MIX = {'reef-water': .9, 'reef-life': .4, 'reef-whale': .24}, LOOP = {'reef-water': 22, 'reef-life': 49.4, 'reef-whale': 58};

window.reefSound = (c, output) => {
  const soft = c.createBiquadFilter(), cv = c.createConvolver(), far = c.createGain();
  soft.type = 'lowpass'; soft.frequency.value = 2400; soft.Q.value = .4; cv.buffer = hall(c); far.gain.value = .5;
  soft.connect(output); soft.connect(cv).connect(far).connect(output);
  const bufs = {}, lane = {}; let on = false;
  const glide = (param, v, time) => param.setTargetAtTime(v, c.currentTime, time);
  const api = {
    files: Object.keys(MIX), names: Object.keys(VOICES),
    load: get => Promise.all(api.files.map(n => get(n + '.mp3').then(b => new Promise((ok, no) => c.decodeAudioData(b, ok, no))).then(b => { bufs[n] = b; }).catch(() => {}))),
    start() {
      if (on) return; on = true; const t = c.currentTime + .05;
      for (const n of api.files) {
        if (!bufs[n]) continue;
        const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = n === 'reef-whale' ? 450 : 12000; f.Q.value = .3;
        s.buffer = bufs[n]; s.loop = true; s.loopStart = .15; s.loopEnd = .15 + LOOP[n];      // the files hold a little more than one turn, so the join is never heard
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n === 'reef-whale' ? MIX[n] * .6 : MIX[n], t + (n === 'reef-whale' ? .5 : 5));
        if (n === 'reef-whale') { f.frequency.value = 1100; api.hello = t; }                        // the little whale is there from the first moment, so his call comes first: it is 9 seconds into the recording (Julia, 28 Dec)
        s.connect(f).connect(g).connect(output); s.start(t, n === 'reef-whale' ? 8.75 : .15); lane[n] = {g, f, s};
      }
      api.t0 = t + 5.1;
    },
    // the whales begin to appear: their deep call comes with them (it is 9 seconds into the recording), not whenever the loop gets there
    whales() {
      const w = lane['reef-whale']; if (!on || !w) return; const t = c.currentTime, g = c.createGain(), s = c.createBufferSource(); api.call = t;
      w.g.gain.cancelScheduledValues(t); w.g.gain.setTargetAtTime(0, t, .15); try { w.s.stop(t + 1); } catch (e) {}
      s.buffer = bufs['reef-whale']; s.loop = true; s.loopStart = .15; s.loopEnd = .15 + LOOP['reef-whale'];
      w.f = c.createBiquadFilter(); w.f.type = 'lowpass'; w.f.frequency.value = 1200; w.f.Q.value = .3;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(MIX['reef-whale'] * .85, t + .5); s.connect(w.f).connect(g).connect(output); s.start(t, 8.75); w.g = g; w.s = s;
    },
    // place: how far along the reef, 0 to 1. eye: how open the whale's eye is, 0 to 1
    frame({place = 0, eye = 0}) {
      if (!on || c.currentTime < api.t0 || c.currentTime - (api.last || 0) < .08) return; api.last = c.currentTime; if (api.call !== undefined && c.currentTime - api.call < 7) { eye = Math.max(eye, .95); if (c.currentTime - api.call < .7) return; }
      const deep = Math.max(0, (place - .8) / .2), w = lane['reef-whale'], l = lane['reef-life'];
      if (l) glide(l.g.gain, MIX['reef-life'] * (1 - .55 * deep) * (1 - .6 * eye), .8);        // the reef goes quiet before the whale
      if (w) { glide(w.g.gain, MIX['reef-whale'] * (.03 + .17 * deep + .75 * eye), 2.5); glide(w.f.frequency, 420 + 250 * deep + 1500 * eye, 2); }
    },
    // an animal says its phrase once. pan: where it is on the screen, -1 to 1
    animal(name, pan = 0) {
      const f = VOICES[name]; if (!f) return false;
      const t = c.currentTime + .03, k = TRIM[name] || 1; let out = soft;
      if (pan && c.createStereoPanner) { out = c.createStereoPanner(); out.pan.value = Math.max(-1, Math.min(1, pan)) * .6; out.connect(soft); }
      f(o => voice(c, out, t, {...o, g: (o.g ?? .3) * k})); return true;
    },
  };
  return api;
};
})();
