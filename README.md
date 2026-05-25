# 企业微信 AI 聊天机器人

基于 Claude API 的企业微信智能对话机器人，支持多轮对话。

## 快速部署步骤

### 第一步：创建企业微信应用

1. 登录 [企业微信管理后台](https://work.weixin.qq.com/wework_admin/)
2. 进入「**应用管理**」→「**创建应用**」→「**机器人**」
3. 填写名称、Logo，保存
4. 获取以下信息：
   - **CorpID**：「我的企业」→「企业信息」
   - **AgentID**：应用详情页
   - **Secret**：应用详情页
5. 生成随机 Token 和 EncodingAESKey（43位随机字符串）
6. **暂时跳过**接收消息设置，等 Railway 部署完成

### 第二步：上传代码到 GitHub

```bash
cd C:\Users\19743\.claude\wework-chatbot
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/wework-chatbot.git
git push -u origin main
```

### 第三步：部署到 Railway

1. 访问 https://railway.app
2. GitHub 登录 → New Project → Deploy from GitHub
3. 选择 `wework-chatbot` 仓库
4. Railway 自动检测 Node.js 并部署
5. 等待部署完成，记下分配的域名（如 `xxx.up.railway.app`）

### 第四步：配置环境变量

在 Railway 的 Variables 中添加：

| 变量名 | 值 |
|--------|-----|
| WECOM_CORP_ID | 企业 ID |
| WECOM_AGENT_ID | 应用 ID |
| WECOM_SECRET | 应用 Secret |
| WECOM_TOKEN | 随机 Token |
| WECOM_ENCODING_AES_KEY | 43位随机字符串 |
| CLAUDE_API_KEY | `sk-10853e627ab3d3bbafe2c81b38a8e57b5e597c7c278f84d7b1b44916d69ced01` |
| CLAUDE_API_BASE | `https://starai.leyaoyao.net` |
| PORT | `3000` |

### 第五步：配置企微回调地址

回到企业微信管理后台 → 应用 → 接收消息设置：

- **URL**: `https://xxx.up.railway.app`
- **Token**: 与 WECOM_TOKEN 一致
- **EncodingAESKey**: 与 WECOM_ENCODING_AES_KEY 一致

点击「保存」，企微会发送 GET 请求验证 URL。

### 第六步：测试

在企微中给机器人发消息，等待 AI 回复。

## 本地测试

```bash
cd C:\Users\19743\.claude\wework-chatbot
npm install

# 创建 .env 文件
cp .env.example .env
# 编辑 .env 填入配置

npm start
```

## 项目结构

```
wework-chatbot/
├── server.js        # 主服务（GET验证 + POST接收 + Claude调用）
├── wecom-util.js    # 企微加解密（SHA1 + AES-256-CBC）
├── package.json    # 依赖声明
├── Procfile        # Railway 启动命令
├── railway.json    # Railway 配置
├── .env.example   # 配置模板
└── .gitignore
```

## 多轮对话

机器人使用内存 Map 存储每个用户的对话历史（最近 20 条消息），保持上下文。

生产环境建议使用 Redis 存储对话历史，避免重启丢失。
