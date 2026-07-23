// 浏览器 TTS 点读封装（Web Speech API）
// 关键原则：
//  1) speak 必须在“用户点击手势”内【同步】调用，绝不能用 setTimeout 包裹（否则桌面 Chrome 静默失败）。
//  2) 很多中文版 Windows 只装了中文语音、没有英文语音 → 朗读英文会静默失败。
//     因此优先选 en-US 语音；若系统无英文语音，则兜底用任意可用语音（带口音但出声），并提示用户安装英文语音。
const TTS = (() => {
  const synth = window.speechSynthesis || null;
  let voice = null;           // 首选 en-US 语音
  let fallbackVoice = null;   // 任意可用语音（系统无英文语音时的兜底）
  let hasEn = false;          // 是否检测到英文(en-US)语音
  let current = null;         // 持有 utterance 引用，避免被 GC 回收导致无声（安卓常见坑）
  let warned = false;         // 已提示过“无英文语音”

  // —— 云端 TTS（可选，默认关闭；详见 web/cloud-tts/README.md）——
  let cloudEnabled = false;   // 是否启用云端 TTS（默认不开启，浏览器 TTS 仍为兜底）
  let cloudEndpoint = '';     // 云端代理地址（不含 query，例如 https://xxx.workers.dev/tts）
  let cloudVoice = '';        // 指定音色（部分云端服务使用）
  let cloudLang = 'en-US';    // 云端语言
  let cloudAudio = null;      // 共享 <audio> 元素，用于播放云端返回的音频 blob

  function pickVoice() {
    if (!synth) return;
    const vs = synth.getVoices() || [];
    voice =
      vs.find((v) => /en[-_]US/i.test(v.lang) && /female|samantha|zira|google|karen|aria|huihui|yaoyao|xiaoxiao/i.test(v.name)) ||
      vs.find((v) => /en[-_]US/i.test(v.lang)) ||
      vs.find((v) => /^en/i.test(v.lang)) ||
      null;
    hasEn = !!voice;
    fallbackVoice = vs[0] || null; // 任意第一个可用语音作为兜底
  }

  if (synth) {
    try { pickVoice(); } catch (e) {}
    if (typeof synth.onvoiceschanged !== 'undefined') synth.onvoiceschanged = pickVoice;
    else if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice);
    // 首次用户交互时预热语音引擎（安卓 Chrome 常处于 paused，需 resume 才出声）
    const warm = () => { try { synth.resume(); } catch (e) {} };
    window.addEventListener('pointerdown', warm, { once: true });
    window.addEventListener('touchstart', warm, { once: true });
    window.addEventListener('mousedown', warm, { once: true });
  }

  function applyOpts(u, opts) {
    opts = opts || {};
    pickVoice(); // 每次取最新语音（处理 voiceschanged 异步加载）
    const v = voice || fallbackVoice;
    if (v) { try { u.voice = v; } catch (e) {} }
    // 只有真正拿到英文语音才强制 en-US；否则交给兜底语音自身语言朗读（带口音但出声）
    if (hasEn) u.lang = 'en-US';
    else if (v) u.lang = v.lang;
    else u.lang = 'en-US';
    u.rate = (opts.rate != null) ? opts.rate : 0.85;   // 慢一点，适合零基础
    u.pitch = (opts.pitch != null) ? opts.pitch : 1.0;
    u.volume = (opts.volume != null) ? opts.volume : 1.0;
    return u;
  }

  // 真正执行发声；保持在调用方手势内同步执行
  function doSpeak(u) {
    u.onerror = (e) => {
      const msg = (e && (e.error || e.message)) || 'unknown';
      if (msg === 'interrupted') return; // 主动打断上一个发声属正常，忽略
      console.warn('TTS error:', msg);
      toast('发音出错：' + msg + '。请确认媒体音量已开，并先点一下页面任意处再试。');
    };
    current = u; // 防 GC
    try { if (synth.paused) synth.resume(); } catch (e) {} // 解 paused 静默失败
    if (synth.speaking || synth.pending) {
      // 打断场景：先 cancel 再【同步】speak。现代 Chrome 取消后同 tick 立即 speak 不会互相吞，
      // 且必须保持在点击手势内同步调用（TTS 红线：绝不包 setTimeout/async/Promise 移出手势）。
      try { synth.cancel(); } catch (e) {}
      try { synth.speak(u); } catch (e) { toast('发音失败：' + ((e && e.message) || e)); }
    } else {
      try { synth.speak(u); }
      catch (e) { toast('发音失败：' + ((e && e.message) || e)); }
    }
  }

  // 浏览器 TTS 发声（始终保持：在手势内同步调用 synth.speak）
  function browserSpeak(text, opts) {
    const u = new SpeechSynthesisUtterance(text || '');
    applyOpts(u, opts);
    doSpeak(u);
  }

  // 云端 TTS：fetch 代理返回的音频 blob，并用共享 <audio> 播放。
  // 成功返回 true（云端已发声）；任何错误或非音频响应返回 false，供调用方回退浏览器 TTS。
  async function playCloud(text, opts) {
    if (!cloudEnabled || !cloudEndpoint) return false;
    if (typeof Audio === 'undefined' || typeof fetch === 'undefined') return false;
    try {
      if (!cloudAudio) cloudAudio = new Audio();
      const url = `${cloudEndpoint}?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(cloudVoice || '')}&lang=${encodeURIComponent(cloudLang || 'en-US')}`;
      const res = await fetch(url);
      if (!res.ok) return false;
      const ct = (res.headers && res.headers.get) ? res.headers.get('content-type') : '';
      if (ct && !/^audio\//i.test(ct)) return false; // 只允许真正的音频响应
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      cloudAudio.onended = () => { try { URL.revokeObjectURL(objUrl); } catch (e) {} };
      cloudAudio.src = objUrl;
      await cloudAudio.play();
      return true;
    } catch (e) {
      return false;
    }
  }

  // 同步在手势内发声（桌面 Chrome 要求）。
  // 若开启云端且文本 ≤ 约 120 字符，先尝试云端；云端失败（或默认关闭）则回退浏览器 TTS。
  function speak(text, opts) {
    if (!synth) { toast('当前浏览器不支持发音，请换 Chrome 浏览器'); return; }
    pickVoice();
    if (!hasEn && !warned) {
      warned = true;
      toast('未检测到英文语音，暂用系统默认语音朗读（带口音）。如需标准美音，请在系统设置中安装 English (United States) 语音。');
    }
    // 云端 TTS：默认关闭。开启时短文本先试云端，失败自动回退浏览器。
    if (cloudEnabled && cloudEndpoint && String(text || '').length <= 120) {
      // 注意：不在 speak 内 await playCloud，以保证默认路径始终在手势内同步发声。
      playCloud(text, opts).then((ok) => { if (!ok) browserSpeak(text, opts); });
      return;
    }
    browserSpeak(text, opts);
  }

  // 自然拼读：逐段慢读。首段同步在手势内发声，后续由 onend 链式触发（无需手势）
  function speakParts(parts, opts) {
    if (!synth) { toast('当前浏览器不支持发音，请换 Chrome 浏览器'); return; }
    const list = (Array.isArray(parts) ? parts : String(parts).split(/[-\s]/)).filter(Boolean);
    let i = 0;
    const step = () => {
      if (i >= list.length) {
        setTimeout(() => {
          const u = new SpeechSynthesisUtterance(list.join(''));
          applyOpts(u, opts);
          doSpeak(u);
        }, 200);
        return;
      }
      const u = new SpeechSynthesisUtterance(list[i]);
      applyOpts(u, { rate: 0.7, pitch: 1.0, ...(opts || {}) });
      u.onend = () => { i++; setTimeout(step, 220); };
      doSpeak(u);
    };
    step(); // 首段同步，保持在手势内
  }

  // 配置云端 TTS。默认全部关闭，浏览器 TTS 仍是兜底。
  // 用法示例（详见 web/cloud-tts/README.md）：
  //   TTS.configure({ cloudEnabled: true, cloudEndpoint: 'https://your-proxy.workers.dev/tts' });
  function configure(opts) {
    opts = opts || {};
    if (typeof opts.cloudEnabled === 'boolean') cloudEnabled = opts.cloudEnabled;
    if (typeof opts.cloudEndpoint === 'string') cloudEndpoint = opts.cloudEndpoint;
    if (typeof opts.cloudVoice === 'string') cloudVoice = opts.cloudVoice;
    if (typeof opts.cloudLang === 'string') cloudLang = opts.cloudLang || 'en-US';
  }

  return {
    speak,
    speakParts,
    configure,
    available: () => !!synth,
    hasEnglishVoice: () => hasEn,
    voiceName: () => (voice || fallbackVoice || {}).name || '',
    stop: () => { if (synth) { try { synth.cancel(); } catch (e) {} } },
  };
})();
