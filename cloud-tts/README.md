# 云端 TTS 代理（免买服务器）

英语点读网站默认用浏览器自带的 Web Speech API 朗读。但在很多安卓平板 /
部分 Windows 上**没有英文语音包**，朗读会静默失败。

本项目提供一份**零依赖、免密钥**的 Serverless 函数，把文本转发给公开的
Google Translate TTS，再把音频字节原样返回。前端 `web/js/tts.js` 在开启
云端时优先调用它，失败自动回退浏览器 TTS（详见 `web/js/tts.js` 的注释）。

> 仓库内**不包含任何密钥**。若改用 Azure / 讯飞，密钥只放在服务端环境变量。

---

## 文件

| 文件 | 说明 |
| --- | --- |
| `tts-proxy.js` | 可直接部署的 Edge/Worker 风格代理（含 Cloudflare / Vercel 两种入口） |
| `README.md` | 本说明 |

---

## 一、部署（任选其一，全部免费额度）

### 方案 A：Cloudflare Workers（推荐，最简单）

1. 打开 <https://dash.cloudflare.com/workers> → 新建 Worker。
2. 把 `tts-proxy.js` 的内容**原样**粘贴进编辑器（已含 `addEventListener('fetch', ...)`）。
3. 保存并部署，得到一个地址如 `https://my-tts.xxx.workers.dev`。
4. 该地址即**端点（endpoint）**，例如 `https://my-tts.xxx.workers.dev`。

> 注意：Worker 路由默认会带上 `/`，前端请求要写成
> `https://my-tts.xxx.workers.dev/tts` 还是 `https://my-tts.xxx.workers.dev`，
> 取决于你的路由配置；本代理读的是 **query 参数**，路径本身任意。

### 方案 B：Vercel Edge Functions

1. 在项目里建 `api/tts.js`，把 `tts-proxy.js` 内容粘贴进去，并**取消注释**
   文件底部的 `export default { async fetch(request){...} }` 那段，删掉
   `addEventListener` 那段。
2. `vercel deploy`，得到 `https://你的域名/api/tts` 作为 endpoint。

---

## 二、在前端开启云端 TTS

编辑 `web/js/tts.js` 末尾的 `configure` 调用（默认 `cloudEnabled:false`，
即不开启），在网站初始化时加上：

```js
// 在 app.js 启动处（boot）或任意早期位置调用：
TTS.configure({
  cloudEnabled: true,
  cloudEndpoint: 'https://你的-worker.workers.dev', // 不含 query
  cloudVoice: '',        // Google 端点忽略此参数；Azure/讯飞 用
  cloudLang: 'en-US',
});
```

前端会按如下规则请求：

```
<cloudEndpoint>?text=<文本>&voice=<音色>&lang=<语言>
```

- `text`：要朗读的文本（自动 encodeURIComponent）。
- `lang`：语言，默认 `en-US`；中文可传 `zh-CN`。
- `voice`：预留给 Azure / 讯飞的音色名，Google 端点不使用。

代理收到后转发到：

```
https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=<lang>&q=<text>
```

> 说明：任务描述里给出的端点是 `translate_ts`；正式可用（能返回音频）的
> 端点是 `translate_tts`，`tts-proxy.js` 默认使用 `translate_tts`。

---

## 三、改用 Azure / 讯飞（需要账号，密钥放服务端）

把密钥保存在**服务端环境变量**（切勿写入前端代码或提交到仓库）：

- **Azure Speech**：`TTS_KEY`、`TTS_REGION`
  调用 `POST https://{region}.tts.speech.microsoft.com/cognitiveservices/v1`
  并带上 `Ocp-Api-Subscription-Key` 与 `voice` 参数。
- **讯飞**：用 `APIKey` / `APISecret` 按官方签名规则生成鉴权 URL 后 `fetch`。

改造方式：在 `tts-proxy.js` 的 `handle()` 中，根据环境变量判断走哪条分支，
**保持「读取 `?text` & `?lang` & `?voice` → 返回 `audio/mpeg`」的契约不变**，
前端 `tts.js` 无需任何改动。

---

## 四、常见问题

- **Q：返回 502？** 上游 TTS 失败或被限流。可重试；或在 `tts.js` 关闭云端，
  直接用浏览器 TTS（默认就是关的）。
- **Q：中文能读吗？** 能，传 `lang=zh-CN` 即可（Google 端点支持多语言）。
- **Q：会暴露我的密钥吗？** 不会。代理在服务端转发，前端只知 endpoint 地址。
- **Q：为什么用云端还要保留浏览器 TTS？** 云端是增强体验，断网 / 代理故障时
  自动回退，保证点读永远可用。
