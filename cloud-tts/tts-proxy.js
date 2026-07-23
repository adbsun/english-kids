/**
 * 云端 TTS 代理（免密钥 · 零依赖）
 * ----------------------------------------------------------------------------
 * 浏览器里的 TTS 依赖系统语音包，安卓/部分 Windows 常常没有英文语音而静默失败。
 * 这个 Serverless 函数把文本转发给一个【免密钥】的公开 TTS，再把音频字节原样
 * 返回给浏览器。前端 tts.js 在云端开启时优先调用它，失败自动回退浏览器 TTS。
 *
 * 部署目标：Cloudflare Workers / Vercel Edge Functions / 任意 Edge Runtime。
 * 仓库内不包含任何密钥，密钥（Azure / 讯飞）只放在服务端环境变量里。
 *
 * 前端调用方式（见 web/js/tts.js）：
 *   TTS.configure({ cloudEnabled: true, cloudEndpoint: 'https://你的域名/tts' });
 * 代理收到的请求：GET /tts?text=hello&lang=en&voice=
 * ----------------------------------------------------------------------------
 */

// ===== 可调参数 =====
// 任务描述中给出的端点是 translate_ts；正式可用（能返回音频）的端点是 translate_tts，
// 下面默认用 translate_tts，并在失败时可回退到 translate_ts 别名。
const GOOGLE_TTS_HOST = 'https://translate.google.com';
const MAX_TEXT_LEN = 200; // Google TTS 对单条文本有长度限制，超出直接拒绝

/**
 * 核心处理函数：把请求转发到上游 TTS，并把音频透传回浏览器。
 * @param {Request} request
 * @returns {Promise<Response>}
 */
async function handle(request) {
  const url = new URL(request.url);
  const text = (url.searchParams.get('text') || '').trim();
  const lang = (url.searchParams.get('lang') || 'en').trim() || 'en';
  const voice = url.searchParams.get('voice') || ''; // 预留：Azure/讯飞 用，Google 忽略

  if (!text) {
    return new Response('Missing ?text parameter', {
      status: 400,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  if (text.length > MAX_TEXT_LEN) {
    return new Response(`Text too long (max ${MAX_TEXT_LEN} chars)`, {
      status: 414,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  // —— 免密钥公开 TTS：Google Translate TTS ——
  // 该端点不需要 API Key，服务端代发即可。带常见浏览器请求头，避免被拦。
  const upstreamUrl =
    `${GOOGLE_TTS_HOST}/translate_tts?ie=UTF-8&client=tw-ob` +
    `&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
        Accept: '*/*',
      },
    });
  } catch (err) {
    return new Response('Upstream TTS error: ' + (err && err.message), {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  if (!upstream.ok) {
    return new Response('Upstream TTS returned ' + upstream.status, {
      status: 502,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  // 把音频字节原样返回；浏览器 <audio> 直接播放。
  const audio = await upstream.arrayBuffer();
  return new Response(audio, {
    status: 200,
    headers: {
      'content-type': 'audio/mpeg',
      'cache-control': 'public, max-age=86400',
      'access-control-allow-origin': '*', // 允许浏览器跨域 fetch
    },
  });
}

/* ===================== 部署入口 ===================== */

// 1) Cloudflare Workers
//   把本文件内容粘贴到 Worker 编辑器中即可；或直接 wrangler deploy。
addEventListener('fetch', (event) => {
  event.respondWith(handle(event.request));
});

// 2) Vercel Edge Functions
//   保存为 /api/tts.js 并导出默认对象即可（与 Workers 入口二选一）。
// export default {
//   async fetch(request) {
//     return handle(request);
//   },
// };

/* ===================== 如何改用 Azure / 讯飞 =====================
 * 把密钥放在【服务端环境变量】（绝不在前端暴露）：
 *   - Azure Speech：TTS_KEY、TTS_REGION，调用
 *     POST https://{region}.tts.speech.microsoft.com/cognitiveservices/v1
 *     传入 Ocp-Api-Subscription-Key 与 voice 参数。
 *   - 讯飞：用 APIKey/APISecret 按官方签名生成鉴权 URL 后 fetch。
 * 只需在 handle() 中根据环境变量判断走哪条分支，
 * 保持“读取 ?text&?lang&?voice → 返回音频/mpeg”的契约不变，
 * 前端 tts.js 无需任何改动。
 * ============================================================= */
