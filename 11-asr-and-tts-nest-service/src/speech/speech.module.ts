/**
 * ============================================================
 * 语音模块（speech.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 组装语音能力：ASR 识别服务 + TTS 中继服务 + 腾讯云 ASR 客户端。
 *
 * 【本模块的两个服务】
 *   SpeechService   —— POST /speech/asr：上传录音文件 → 腾讯云识别成文字
 *   TtsRelayService —— /speech/tts/ws：文字流 → 腾讯云 TTS → 音频流（中继）
 *
 * 【学习要点：把第三方 SDK 客户端注册成 Provider】
 * 腾讯云 SDK 的 Client 也不是 Nest 服务，同样用
 * token + useFactory 注入（'ASR_CLIENT'）：
 *   - 凭证从 .env 读（SECRET_ID / SECRET_KEY）
 *   - region 固定 ap-shanghai（ASR 服务地域）
 *   - 请求超时 30 秒
 * 之后 SpeechService 构造函数 @Inject('ASR_CLIENT') 即可使用。
 *
 * 【exports: [TtsRelayService] 的原因】
 * main.ts 里要 app.get(TtsRelayService) 给 WS 连接做登记，
 * 虽然是"全局 app 取"，服务本身必须在模块里注册并可导出。
 */

import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SpeechService } from './speech.service.js';
import { SpeechController } from './speech.controller.js';
import { TtsRelayService } from './tts-relay.service.js';
import * as tencentcloud from 'tencentcloud-sdk-nodejs';

// 腾讯云 ASR（语音识别）客户端类。
// SDK 按产品/版本分层：asr（产品）. v20190614（API 版本）. Client
const AsrClient = tencentcloud.asr.v20190614.Client;

@Module({
  providers: [
    SpeechService,
    TtsRelayService,
    {
      // 把腾讯云 ASR 客户端注册为可注入的 Provider
      provide: 'ASR_CLIENT',
      useFactory: (configService: ConfigService) => {
        return new AsrClient({
          // 密钥对：从 .env 读取（腾讯云控制台获取）
          credential: {
            secretId: configService.get<string>('SECRET_ID'),
            secretKey: configService.get<string>('SECRET_KEY'),
          },
          // 服务地域：上海
          region: 'ap-shanghai',
          profile: {
            httpProfile: {
              reqMethod: 'POST', // 识别用 POST 提交音频数据
              reqTimeout: 30,    // 30 秒超时
            },
          },
        });
      },
      inject: [ConfigService],
    },
  ],
  controllers: [SpeechController],
  // 导出 TtsRelayService：main.ts 挂载 WS 时要用它登记客户端
  exports: [TtsRelayService],
})
export class SpeechModule { }
