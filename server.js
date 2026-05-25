/**
 * 企业微信 AI 聊天机器人
 * 接收用户消息 → Claude API → 回复用户
 */

require('dotenv').config();
const express = require('express');
const axios = require('axios');
const wecom = require('./wecom-util');

const app = express();
app.use(express.raw({ type: 'application/xml', limit: '10mb' }));
app.use(express.json());

// 配置
const WECOM_CORP_ID = process.env.WECOM_CORP_ID;
const WECOM_AGENT_ID = process.env.WECOM_AGENT_ID;
const WECOM_SECRET = process.env.WECOM_SECRET;
const WECOM_TOKEN = process.env.WECOM_TOKEN;
const WECOM_ENCODING_AES_KEY = process.env.WECOM_ENCODING_AES_KEY;
const CLAUDE_API_KEY = process.env.CLAUDE_API_KEY;
const CLAUDE_API_BASE = process.env.CLAUDE_API_BASE || 'https://starai.leyaoyao.net';

// 多轮对话历史（内存存储，生产环境建议用 Redis）
const userConversations = new Map();
const MAX_HISTORY = 20;

// 获取 Access Token（带缓存）
let tokenCache = { token: null, expiresAt: 0 };

async function getAccessToken() {
  const now = Date.now();
  if (tokenCache.token && tokenCache.expiresAt > now) {
    return tokenCache.token;
  }

  const url = `https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=${WECOM_CORP_ID}&corpsecret=${WECOM_SECRET}`;
  const resp = await axios.get(url);
  const data = resp.data;

  if (data.errcode !== 0) {
    throw new Error(`获取 AccessToken 失败: ${JSON.stringify(data)}`);
  }

  tokenCache.token = data.access_token;
  tokenCache.expiresAt = now + (data.expires_in - 200) * 1000;
  return data.access_token;
}

// 调用 Claude API
async function askClaude(userOpenId, userMessage) {
  // 获取/初始化对话历史
  let history = userConversations.get(userOpenId) || [];

  const systemPrompt = `你是一位专业、友好、有帮助的 AI 助手。请用简洁清晰的语言回复用户。`;

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history,
    { role: 'user', content: userMessage }
  ];

  try {
    const resp = await axios.post(
      `${CLAUDE_API_BASE}/v1/messages`,
      {
        model: 'claude-opus-4-5',
        messages: messages,
        max_tokens: 1024
      },
      {
        headers: {
          'Authorization': `Bearer ${CLAUDE_API_KEY}`,
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
          'x-api-key': CLAUDE_API_KEY
        },
        timeout: 30000
      }
    );

    const reply = resp.data.content?.[0]?.text || '抱歉，我暂时无法回答这个问题。';

    // 保存对话历史
    history.push({ role: 'user', content: userMessage });
    history.push({ role: 'assistant', content: reply });

    // 限制历史长度
    if (history.length > MAX_HISTORY * 2) {
      history = history.slice(history.length - MAX_HISTORY * 2);
    }

    userConversations.set(userOpenId, history);

    return reply;
  } catch (err) {
    console.error('Claude API 错误:', err.response?.data || err.message);
    return '抱歉，AI 服务暂时不可用，请稍后再试。';
  }
}

// 发送消息给用户
async function sendMessage(userOpenId, content) {
  const token = await getAccessToken();
  const url = `https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=${token}`;

  // 企微消息最大长度 2048
  const maxLen = 2048;
  const chunks = [];
  for (let i = 0; i < content.length; i += maxLen) {
    chunks.push(content.slice(i, i + maxLen));
  }

  for (const chunk of chunks) {
    await axios.post(url, {
      touser: userOpenId,
      msgtype: 'text',
      agentid: parseInt(WECOM_AGENT_ID),
      text: { content: chunk }
    });
  }
}

// GET / - 企微 URL 验证
app.get('/', async (req, res) => {
  const { msg_signature, timestamp, nonce, echostr } = req.query;

  if (!echostr) {
    return res.send('企业微信 AI 聊天机器人服务运行中');
  }

  try {
    // 解密 echostr
    const decrypted = wecom.AESDecrypt(WECOM_ENCODING_AES_KEY, echostr);
    res.send(decrypted);
  } catch (err) {
    console.error('URL 验证失败:', err.message);
    res.status(400).send('验证失败');
  }
});

// POST / - 接收消息
app.post('/', async (req, res) => {
  try {
    const body = req.body.toString('utf8');
    const { msg_signature, timestamp, nonce } = req.query;

    // 解析 XML
    const xml = wecom.parseXML(body);

    // 验证签名
    if (!wecom.verifySignature(WECOM_TOKEN, timestamp, nonce, msg_signature, xml.Encrypt)) {
      console.error('签名验证失败');
      return res.status(400).send('签名验证失败');
    }

    // 解密消息
    const decrypted = wecom.AESDecrypt(WECOM_ENCODING_AES_KEY, xml.Encrypt);
    const msg = wecom.parseXML(decrypted);

    console.log(`收到消息 from ${msg.FromUserName}: ${msg.Content}`);

    // 只处理文本消息
    if (msg.MsgType !== 'text') {
      // 忽略图片、语音等，仅回复确认
      return res.send('success');
    }

    const userOpenId = msg.FromUserName;
    const userMessage = msg.Content;

    // 回复 success（异步处理 AI 回复）
    res.send('success');

    // 调用 Claude
    const reply = await askClaude(userOpenId, userMessage);
    console.log(`AI 回复 to ${userOpenId}: ${reply}`);

    // 发送回复
    await sendMessage(userOpenId, reply);

  } catch (err) {
    console.error('处理消息出错:', err.message);
    res.send('success'); // 企微要求返回 success
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`企业微信 AI 聊天机器人已启动，端口 ${PORT}`);
});
