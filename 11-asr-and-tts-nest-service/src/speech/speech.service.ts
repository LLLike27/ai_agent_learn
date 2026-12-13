/**
 * ============================================================
 * 语音识别服务（speech.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 调腾讯云 ASR 的"一句话识别"（SentenceRecognition）API，
 * 把上传的音频文件转成文字。
 *
 * 【一句话识别 vs 实时识别】
 * 腾讯 ASR 有两种模式：
 *   一句话识别（本 demo 用）——整段音频打包上传，HTTP 请求，
 *     适合 ≤60 秒的短录音，实现简单
 *   实时语音识别——音频流分片通过 WebSocket 持续推送，
 *     边说边出字，适合聊天/字幕等实时场景
 *
 * 【学习要点：音频格式必须"如实上报"】
 * 腾讯一句话识别支持的格式（VoiceFormat 取值）：
 *   wav / pcm / ogg-opus / speex / silk / mp3 / m4a / aac
 *
 * 注意 webm 不在列表里！各浏览器 MediaRecorder 的真实产出：
 *   Firefox      → audio/ogg;codecs=opus（腾讯原生支持，直接上传）
 *   Chrome/Edge  → audio/webm（腾讯不支持 ogg 封装！Chrome 根本录不出 ogg）
 *   Safari       → audio/mp4（AAC，腾讯按 m4a 处理）
 * 因此前端（asr-ai-stream.html）会在录音结束后检查格式：
 * 遇到 webm 等腾讯不认识的格式，先用 Web Audio API 解码重采样成
 * 16kHz 单声道 WAV 再上传，到达这里的音频理论上都已在白名单内。
 *
 * 后端仍保留 mimetype → VoiceFormat 映射 + 明确报错作为最后一道防线：
 * 不认识的格式直接 400，而不是把错传给腾讯云换一个难懂的报错。
 */

import { BadRequestException, Inject, Injectable } from '@nestjs/common';
// 只导入类型（import type）：运行时不加载 SDK 包，纯类型引用
import type * as tencentcloud from 'tencentcloud-sdk-nodejs';

// 上传文件对象的形状（和 controller 里保持一致）
type UploadedAudio = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

// 用 SDK 的类型反推 Client 实例类型（比手写省事且自动跟随 SDK 版本）
// InstanceType<typeof X>：X 是类构造函数时，得到它的实例类型
type AsrClient = InstanceType<typeof tencentcloud.asr.v20190614.Client>;

/**
 * mimetype → 腾讯 VoiceFormat 映射表
 * key 匹配时会先去掉 ";codecs=xxx" 后缀（如 audio/ogg;codecs=opus → audio/ogg）
 */
const MIME_TO_VOICE_FORMAT: Record<string, string> = {
  'audio/ogg': 'ogg-opus', // Firefox 的 MediaRecorder 产出（Chrome 录不出 ogg！）
  // 注意：故意不映射 audio/webm —— webm 容器腾讯不认识，
  // 谎报成 wav/ogg-opus 只会换来腾讯侧一个难懂的解码错误；
  // 正常浏览器录音已被前端转成 wav，走到 400 的都是绕过前端直接调 API 的情况
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/mp4': 'm4a', // 注意：m4a 常见 mimetype 是 audio/mp4 或 audio/x-m4a
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
};

@Injectable()
export class SpeechService {
  // 注入 speech.module.ts 里注册的 'ASR_CLIENT'（腾讯云客户端）
  constructor(@Inject('ASR_CLIENT') private readonly asrClient: AsrClient) {}

  /**
   * 一句话识别
   * @param file 前端上传的音频文件
   * @returns 识别出的文本
   */
  async recognizeBySentence(file: UploadedAudio): Promise<string> {
    // ---------- 根据真实 mimetype 推断音频格式 ----------
    // 去掉 ";codecs=opus" 这类参数后缀，只留主类型
    const mimeType = (file.mimetype || '').split(';')[0].trim().toLowerCase();
    const voiceFormat = MIME_TO_VOICE_FORMAT[mimeType];

    if (!voiceFormat) {
      // 能走到这里说明绕过了前端页面（页面会把 webm 转成 wav 再上传），
      // 比如用 Postman 直接传了个 webm/avi。给出明确指引而不是腾讯的天书报错。
      throw new BadRequestException(
        `不支持的音频格式：${file.mimetype || '未知'}。` +
          `支持的格式：ogg-opus、mp3、wav、m4a、aac。` +
          `提示：webm 不被腾讯一句话识别支持，请先转码为 wav 再上传。`,
      );
    }

    // 音频二进制 → base64 字符串（腾讯 API 要求 base64 传输）
    const audioBase64 = file.buffer.toString('base64');

    // 调用一句话识别 API
    const result = await this.asrClient.SentenceRecognition({
      // 引擎类型：16k_zh = 16kHz 中文普通话（中英混合也支持）
      EngSerViceType: '16k_zh',
      // 数据来源：1 = 音频数据直接放在请求体里（0 = 音频 URL）
      SourceType: 1,
      // base64 编码后的音频数据
      Data: audioBase64,
      // 原始音频字节数（注意是 base64 编码前的 buffer.length）
      DataLen: file.buffer.length,
      // 音频格式：由 mimetype 映射得出（不再写死）
      VoiceFormat: voiceFormat,
    });

    // 识别结果文本；失败/无声时 Result 可能为空，兜底空串
    return result.Result ?? '';
  }
}
