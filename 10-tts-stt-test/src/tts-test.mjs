
import "dotenv/config";
import tencentcloud from "tencentcloud-sdk-nodejs-tts";
import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";

const client = new tencentcloud.tts.v20190823.Client({
    credential: {
        secretId: process.env.SECRET_ID,
        secretKey: process.env.SECRET_KEY,
    },
    region: "ap-beijing",
    profile: {
        httpProfile: {
            endpoint: "tts.tencentcloudapi.com",
        },
    },
});

async function textToSpeech(text) {
    try {
        // 1. 配置语音合成参数
        const params = {
            Text: text,
            SessionId: randomUUID(),
            VoiceType: 502006,
            Codec: "mp3",
        };

        // 2. 请求腾讯云 TTS 服务
        const data = await client.TextToVoice(params);

        // 3. Base64 解码
        const audioBuffer = Buffer.from(data.Audio, "base64");

        // 4. 保存音频文件
        const outputPath = "./output1.mp3";
        await fs.writeFile(outputPath, audioBuffer);

        console.log("MP3 已保存至：", outputPath);

        return outputPath;
    } catch (error) {
        console.error("语音合成失败：", error);
        throw error;
    }
}

// 执行
textToSpeech(
    "下班路上，我还在为晚霞开心。突然电话响起：系统崩了。"
);
