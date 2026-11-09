/**
 * ============================================================
 * AI 模块（ai.module.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 组装 AI 对话能力：注册 SSE 控制器 + 对话服务 + 大模型客户端。
 *
 * 【学习要点：自定义 Provider 注册模型实例】
 * LangChain 的 ChatOpenAI 不是 NestJS 服务，无法直接当
 * provider 注册，所以用 token + useFactory 的标准姿势：
 *   provide: 'CHAT_MODEL' + 工厂函数创建实例。
 * AiService 里用 @Inject('CHAT_MODEL') 取用。
 *
 * 【注意 .env 变量名】
 * 本项目读的是 OPENAI_MODEL_NAME1 / OPENAI_API_KEY1 / OPENAI_BASE_URL1
 * （带 1 后缀，和同工作区其他 demo 区分），.env 里两组都有，
 * 改配置时别改错组。
 */

import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';
import { AiController } from './ai.controller.js';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';

@Module({
  controllers: [AiController],
  providers: [
    AiService,
    {
      // 注册名（token）：AiService 构造函数里 @Inject('CHAT_MODEL')
      provide: 'CHAT_MODEL',
      // 工厂：注入 ConfigService，创建大模型客户端
      useFactory: (configService: ConfigService) => {
        return new ChatOpenAI({
          model: configService.get('OPENAI_MODEL_NAME1'),
          apiKey: configService.get('OPENAI_API_KEY1'),
          configuration: {
            // baseURL 指向兼容 OpenAI 协议的服务（如阿里 DashScope）
            baseURL: configService.get('OPENAI_BASE_URL1'),
          },
        });
      },
      inject: [ConfigService],
    },
  ],
})
export class AiModule { }
