/**
 * ============================================================
 * 根模块（app.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 总装配车间：把 AI 模块、语音模块、配置、事件总线、
 * 静态资源托管组装到一起。
 *
 * 【模块依赖图】
 *
 *   AppModule
 *   ├── AiModule        —— AI 对话（SSE 流式，emit TTS 事件）
 *   ├── SpeechModule    —— ASR 识别 + TTS 中继（监听 TTS 事件）
 *   ├── ConfigModule    —— 读 .env（全局）
 *   ├── EventEmitterModule —— 事件总线（连接上面两个模块）
 *   └── ServeStaticModule  —— 托管 public/ 前端页面
 *
 * 【关键设计：AiModule 和 SpeechModule 互相不认识】
 * AiService 只管"生成文本 + 发事件"，根本不知道有 TTS；
 * TtsRelayService 只管"收事件 + 推音频"，不关心文本谁产的。
 * 两者靠 EventEmitterModule 的事件总线解耦——
 * 这就是为什么 ai.module.ts 里没有 import SpeechModule。
 */

import { Module } from '@nestjs/common';
import { join } from 'node:path';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AiModule } from './ai/ai.module.js';
import { ConfigModule } from '@nestjs/config';
import { SpeechModule } from './speech/speech.module.js';
import { ServeStaticModule } from '@nestjs/serve-static';
import { EventEmitterModule } from '@nestjs/event-emitter';

@Module({
  imports: [
    AiModule,
    // 配置模块：读取 .env，isGlobal 全局可用
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // 事件总线：AiService 与 TtsRelayService 的"邮电局"。
    // maxListeners: 200 —— 放宽单事件最大监听器数（默认 10），
    // 这里其实监听器很少，属于防御性配置
    EventEmitterModule.forRoot({
      maxListeners: 200,
    }),
    // 静态资源：public/ 下的 html 直接作为网页访问
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'public'),
    }),
    SpeechModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
