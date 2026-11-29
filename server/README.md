# AI 造句评改后台

这个目录提供一个最小 Node.js 后台，微信小程序只把句子发到这里，OpenAI API 密钥不会出现在小程序代码中。

1. 在服务器环境变量中设置 `OPENAI_API_KEY`，可选设置 `OPENAI_MODEL`。
2. 用 Node.js 18+ 运行：`node server/ai-sentence-check.js`。
3. 部署为微信允许访问的 HTTPS 域名，并在微信公众平台添加到 request 合法域名。
4. 把完整接口地址填入 `config/index.js` 的 `aiSentence.endpoint`。

正式上线前应在此接口前增加用户鉴权、调用频率限制和日志脱敏。
