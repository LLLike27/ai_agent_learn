/**
 * ============================================================
 * 语音识别控制器（speech.controller.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 暴露 ASR 接口：POST /speech/asr
 * 前端把录好的音频文件用 FormData（字段名 audio）上传，
 * 返回识别出的文字 { text: "..." }。
 *
 * 【学习要点 1：文件上传】
 * @UseInterceptors(FileInterceptor('audio'))：
 * FileInterceptor 是 Multer 的拦截器，'audio' 是 FormData 字段名。
 * 它把上传的文件解析成 Express.Multer.File 对象，
 * @UploadedFile() 装饰器把它注入到参数里。
 *
 * 【学习要点 2：为什么是 HTTP 而不是 WS？】
 * 录音是"说完一整句再上传"（非实时），
 * 一问一答用 HTTP 简单直接；
 * 而 TTS 音频是流式持续下发，才需要 WebSocket。
 *
 * 【学习要点 3：上传必须限制大小】
 * 不配 limits 的话，任意大的文件会整份读进内存；
 * 而腾讯一句话识别本身也要求音频 ≤1MB（base64 前）量级。
 * 超限时 Multer 会抛错，NestJS 自动转成 413 响应。
 */

import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SpeechService } from './speech.service.js';

// 10MB：demo 用途的上限（再大就该走对象存储 + URL 模式了）
const MAX_AUDIO_SIZE = 10 * 1024 * 1024;

@Controller('speech')
export class SpeechController {
  constructor(private readonly speechService: SpeechService) {}

  /**
   * 一句话识别接口
   * 请求：multipart/form-data，audio 字段 = 音频文件
   * 响应：{ text: "识别出的文字" }
   */
  @Post('asr')
  // FileInterceptor('audio', { limits })：
  // 超过 fileSize 上限时 Multer 中止接收，抛 413 Payload Too Large
  @UseInterceptors(
    FileInterceptor('audio', {
      limits: {
        fileSize: MAX_AUDIO_SIZE, // 单文件最大 10MB
      },
    }),
  )
  async recognize(
    // Multer 文件对象的形状（这里用内联类型描述用到的字段）
    @UploadedFile()
    file?: {
      buffer: Buffer;       // 文件二进制内容（在内存里）
      originalname: string; // 原始文件名
      mimetype: string;     // MIME 类型，如 audio/ogg（service 靠它推断格式）
      size: number;         // 字节数
    },
  ) {
    // 空文件 / 没传文件 → 400（前端能收到明确的中文提示）
    if (!file?.buffer?.length) {
      throw new BadRequestException(
        '请通过 FormData 的 audio 字段上传音频文件',
      );
    }

    // 交给服务层：mimetype → 格式映射 + 调腾讯云识别
    const text = await this.speechService.recognizeBySentence(file);
    return { text };
  }
}
