/**
 * 企业微信消息加解密工具
 * 使用 SHA1 签名验证 + AES-256-CBC 消息加解密
 */

const crypto = require('crypto');

// SHA1 签名验证
function sha1Sort(token, timestamp, nonce, encrypt) {
  const arr = [token, timestamp, nonce, encrypt].sort();
  return crypto.createHash('sha1').update(arr.join('')).digest('hex');
}

function verifySignature(token, timestamp, nonce, msg_signature, encrypt) {
  const expected = sha1Sort(token, timestamp, nonce, encrypt);
  return expected === msg_signature;
}

// AES-256-CBC 加解密
function AESKey(encodingAesKey) {
  const key = Buffer.from(encodingAesKey + '=', 'base64');
  return key;
}

function AESDecrypt(encodingAesKey, encrypt) {
  const aesKey = AESKey(encodingAesKey);

  // 解密
  const decipher = crypto.createDecipheriv('aes-256-cbc', aesKey, aesKey);
  decipher.setAutoPadding(false);

  let decrypted = Buffer.concat([
    decipher.update(Buffer.from(encrypt, 'base64')),
    decipher.final()
  ]);

  // 去除随机16字节 + 4字节消息长度 + 4字节corpid长度
  const msgLen = decrypted.readUInt32BE(16);
  const msg = decrypted.slice(20, 20 + msgLen).toString('utf8');

  return msg;
}

function AESEncrypt(encodingAesKey, corpid, msg) {
  const aesKey = AESKey(encodingAesKey);

  // 随机16字节 + 4字节msgLen + msg + 4字节corpidLen + corpid
  const randomBytes = crypto.randomBytes(16);
  const msgBuf = Buffer.from(msg, 'utf8');
  const corpidBuf = Buffer.from(corpid, 'utf8');

  const msgLenBuf = Buffer.alloc(4);
  msgLenBuf.writeUInt32BE(msgBuf.length, 0);

  const corpidLenBuf = Buffer.alloc(4);
  corpidLenBuf.writeUInt32BE(corpidBuf.length, 0);

  const plaintext = Buffer.concat([randomBytes, msgLenBuf, msgBuf, corpidLenBuf, corpidBuf]);

  // PKCS7 padding
  const blockSize = 32;
  const padLen = blockSize - (plaintext.length % blockSize);
  const padding = Buffer.alloc(padLen, padLen);
  const padded = Buffer.concat([plaintext, padding]);

  const cipher = crypto.createCipheriv('aes-256-cbc', aesKey, aesKey);
  cipher.setAutoPadding(false);

  const encrypted = Buffer.concat([
    cipher.update(padded),
    cipher.final()
  ]);

  return encrypted.toString('base64');
}

// XML 解析（简化版）
function parseXML(xmlStr) {
  const result = {};
  const regex = /<(\w+)><!\[CDATA\[([\s\S]*?)\]\]><\/\1>/g;
  let match;
  while ((match = regex.exec(xmlStr)) !== null) {
    result[match[1]] = match[2];
  }
  return result;
}

function buildXML(obj) {
  let xml = '<xml>\n';
  for (const [key, value] of Object.entries(obj)) {
    xml += `  <${key}><![CDATA[${value}]]></${key}>\n`;
  }
  xml += '</xml>';
  return xml;
}

module.exports = {
  verifySignature,
  AESDecrypt,
  AESEncrypt,
  parseXML,
  buildXML,
  sha1Sort
};
