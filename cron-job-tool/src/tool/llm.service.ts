/**
 * ============================================================
 * LLM 模型服务（llm.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 创建并对外提供 LangChain 的 ChatOpenAI 模型实例。
 * 所有需要"跟大模型对话"的地方（AiService、JobAgentService）
 * 都注入同一个 'CHAT_MODEL'，统一在这里管理模型配置。
 *
 * 【学习要点】
 * 1. LangChain 的 ChatOpenAI 是"模型客户端"的封装，
 *    兼容所有 OpenAI 接口格式的服务（官方/中转/本地模型）
 * 2. 通过 baseURL 指向兼容 OpenAI 协议的第三方服务时，
 *    只需换 base URL + API Key，代码一行不用改
 * 3. 真正把模型实例放进 DI 容器的动作在 tool.module.ts 里
 *    （provide: 'CHAT_MODEL', useFactory: (svc) => svc.getModel()）
 */

import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';

@Injectable()
export class LlmService {
  // 属性注入的写法（等价于构造函数注入）：
  // ConfigModule 注册为 isGlobal 后，任何地方都能注入 ConfigService
  @Inject(ConfigService)
  private readonly configService: ConfigService;

  /**
   * 创建大模型客户端实例
   *
   * 三个配置全部来自 .env 文件：
   *   OPENAI_MODEL_NAME —— 模型名，如 'gpt-4o-mini'、'deepseek-chat' 等
   *   OPENAI_API_KEY    —— 接口密钥
   *   OPENAI_BASE_URL   —— 接口地址（不配则默认官方 api.openai.com）
   */
  getModel() {
    return new ChatOpenAI({
      model: this.configService.get('OPENAI_MODEL_NAME'),
      apiKey: this.configService.get('OPENAI_API_KEY'),
      configuration: {
        baseURL: this.configService.get('OPENAI_BASE_URL'),
      },
    });
  }
}
