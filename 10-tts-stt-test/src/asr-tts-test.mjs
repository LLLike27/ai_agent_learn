
import "dotenv/config";
import fs from "node:fs/promises";
import WebSocket from "ws";
import { createHmac, randomInt, randomUUID } from "node:crypto";

const SECRET_ID = process.env.SECRET_ID;
const SECRET_KEY = process.env.SECRET_KEY;
const APP_ID = process.env.APP_ID;

const AUDIO_FILE = "./output3.pcm";

// 16kHz * 16bit * 单声道 * 200ms = 6400字节
const CHUNK_SIZE = 6400;
const CHUNK_INTERVAL = 200;

// 延迟函数
const sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

// 生成 WebSocket 鉴权地址
function createWsUrl() {
  const timestamp = Math.floor(Date.now() / 1000);

  const params = {
    engine_model_type: "16k_zh",
    expired: timestamp + 86400,
    nonce: randomInt(1, 1000000000),
    secretid: SECRET_ID,
    timestamp,
    voice_format: 1, // PCM
    voice_id: randomUUID(),
  };

  // 参数按字典序排序
  const queryString = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  // 拼接签名原文
  const signText =
    `asr.cloud.tencent.com/asr/v2/${APP_ID}?${queryString}`;

  // HMAC-SHA1 + Base64
  const signature = createHmac("sha1", SECRET_KEY)
    .update(signText)
    .digest("base64");

  // 拼接最终请求地址
  const url =
    `wss://asr.cloud.tencent.com/asr/v2/${APP_ID}?` +
    `${queryString}&signature=${encodeURIComponent(signature)}`;

  return url;
}

// 分片发送音频
async function sendAudio(ws, audioBuffer) {
  console.log("开始上传音频...");

  for (let offset = 0; offset < audioBuffer.length; offset += CHUNK_SIZE) {
    const chunk = audioBuffer.subarray(
      offset,
      Math.min(offset + CHUNK_SIZE, audioBuffer.length)
    );

    // 发送二进制音频
    ws.send(chunk, { binary: true });

    console.log(
      `已发送：${Math.min(offset + chunk.length, audioBuffer.length)}/${audioBuffer.length}`
    );

    // 控制发送速度
    if (offset + CHUNK_SIZE < audioBuffer.length) {
      await sleep(CHUNK_INTERVAL);
    }
  }

  // 通知腾讯云音频发送完毕
  ws.send(JSON.stringify({ type: "end" }));

  console.log("音频上传完成，等待最终识别结果...");
}

async function run() {
  if (!SECRET_ID || !SECRET_KEY || !APP_ID) {
    throw new Error("请检查 .env 中的腾讯云密钥和 APP_ID");
  }

  // 读取 PCM 音频
  const audioBuffer = await fs.readFile(AUDIO_FILE);

  console.log("音频大小：", audioBuffer.length, "字节");

  const url = createWsUrl();

  // 创建 WebSocket 连接
  const ws = new WebSocket(url);

  let started = false;

  ws.on("open", () => {
    console.log("WebSocket 连接已建立，等待腾讯云鉴权...");
  });

  ws.on("message", (message) => {
    try {
      const data = JSON.parse(message.toString());

      // 检查接口错误
      if (data.code !== 0) {
        console.error("识别失败：", data);
        ws.close();
        return;
      }

      // 握手成功，开始上传音频
      if (!started && !data.result && !data.final) {
        started = true;
        console.log("腾讯云鉴权成功！");
        sendAudio(ws, audioBuffer).catch((err) => {
          console.error("音频上传失败：", err);
          ws.close();
        });
        return;
      }

      // 接收识别结果
      if (data.result) {
        const {
          slice_type,
          index,
          voice_text_str,
        } = data.result;

        console.log(
          `[第${index}句] ${slice_type === 2 ? "最终结果" : "识别中"}：`,
          voice_text_str
        );
      }

      // 全部识别完成
      if (data.final === 1) {
        console.log("全部识别完成！");
        ws.close();
      }
    } catch (err) {
      console.error("消息解析失败：", err);
    }
  });

  ws.on("error", (err) => {
    console.error("WebSocket 错误：", err);
  });

  ws.on("close", (code, reason) => {
    console.log("WebSocket 已关闭：", code, reason.toString());
  });
}

run().catch(console.error);
