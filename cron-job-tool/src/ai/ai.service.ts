/**
 * ============================================================
 * AI 对话服务（ai.service.ts）★ 前台 Agent 核心 ★
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 实现"Agent Loop"（智能体循环）——AI 使用工具的标准范式：
 *
 *   ┌────────────────────────────────────────────────┐
 *   │  1. 把 [系统提示词 + 用户问题 + 历史消息] 发给模型   │
 *   │  2. 模型回复：                                   │
 *   │     a. 纯文本            → 这就是最终答案，结束    │
 *   │     b. tool_calls 工具调用 → 执行工具，把结果以    │
 *   │        ToolMessage 追加到消息列表，回到第 1 步      │
 *   └────────────────────────────────────────────────┘
 *
 * 模型可能连续调用多个工具（查时间 → 创建定时任务 → 回答用户），
 * while(true) 循环就是给它"多轮思考"的机会。
 *
 * 【两个入口方法】
 *   runChain(query)        —— 非流式：跑完整个循环后一次性返回
 *   runChainStream(query)  —— 流式：  最终答案边生成边 yield（SSE 用）
 *
 * 【消息类型速查（LangChain）】
 *   SystemMessage —— 系统提示词（设定 AI 的人设和规则）
 *   HumanMessage  —— 用户输入
 *   AIMessage     —— 模型输出（可能带 tool_calls 字段）
 *   ToolMessage   —— 工具执行结果（必须带 tool_call_id，
 *                    告诉模型这是哪次调用的结果）
 */

import { Inject, Injectable } from '@nestjs/common';
import { ChatOpenAI } from '@langchain/openai';
import {
  AIMessage,
  AIMessageChunk,
  BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from '@langchain/core/messages';
import { Runnable } from '@langchain/core/runnables';

/**
 * 下面是最初版本的内联工具定义，只是保留做参考，不再实际使用。
 * （早期 demo：把假用户数据直接写死在文件里，工具也内联定义；
 *  后来演进为：数据放 UserService，工具拆到 ToolModule，
 *  还新增了发邮件/搜索/CRUD/定时任务等工具）
 *
 * const database = {
 *   users: {
 *     '001': { id: '001', name: '张三', email: 'zhangsan@example.com', role: 'admin' },
 *     '002': { id: '002', name: '李四', email: 'lisi@example.com', role: 'user' },
 *     '003': { id: '003', name: '王五', email: 'wangwu@example.com', role: 'user' },
 *   },
 * };
 *
 * const queryUserArgsSchema = z.object({
 *   userId: z.string().describe('用户 ID，例如: 001, 002, 003'),
 * });
 *
 * type QueryUserArgs = {
 *   userId: string;
 * };
 *
 * const queryUserTool = tool(
 *   async ({ userId }: QueryUserArgs) => {
 *     const user = database.users[userId];
 *
 *     if (!user) {
 *       return `用户 ID ${userId} 不存在。可用的 ID: 001, 002, 003`;
 *     }
 *
 *     return `用户信息：\n- ID: ${user.id}\n- 姓名: ${user.name}\n- 邮箱: ${user.email}\n- 角色: ${user.role}`;
 *   },
 *   {
 *     name: 'query_user',
 *     description:
 *       '查询数据库中的用户信息。输入用户 ID，返回该用户的详细信息（姓名、邮箱、角色）。',
 *     schema: queryUserArgsSchema,
 *   },
 * );
 */

@Injectable()
export class AiService {
  /**
   * "绑定了工具的模型"：
   * bindTools 把 6 个工具的 name/description/schema 发给模型，
   * 之后模型的回复里才可能出现 tool_calls。
   * 类型 Runnable<BaseMessage[], AIMessage> =
   *   "输入消息数组 → 输出 AI 消息"的可调用对象
   */
  private readonly modelWithTools: Runnable<BaseMessage[], AIMessage>;

  constructor(
    // 按 token 注入大模型客户端（在 ToolModule 里注册的 'CHAT_MODEL'）
    @Inject('CHAT_MODEL') model: ChatOpenAI,
    // 按 token 注入 6 个工具（都是在 ToolModule / AiModule 里
    // 用 useFactory 创建的 LangChain tool 对象）
    @Inject('QUERY_USER_TOOL') private readonly queryUserTool: any,
    @Inject('SEND_MAIL_TOOL') private readonly sendMailTool: any,
    @Inject('WEB_SEARCH_TOOL') private readonly webSearchTool: any,
    @Inject('DB_USERS_CRUD_TOOL') private readonly dbUsersCrudTool: any,
    @Inject('TIME_NOW_TOOL') private readonly timeNowTool: any,
    @Inject('CRON_JOB_TOOL') private readonly cronJobTool: any,
  ) {
    // 把所有工具绑定到模型上。
    // 注意：bindTools 只是把"工具说明书"随请求发给模型，
    // 真正执行工具的是我们自己的代码（见下方 while 循环）
    this.modelWithTools = model.bindTools([
      this.queryUserTool,
      this.sendMailTool,
      this.webSearchTool,
      this.dbUsersCrudTool,
      this.timeNowTool,
      this.cronJobTool,
    ]);
  }

  /**
   * ================================================================
   * 方法一：非流式 Agent 循环
   * ================================================================
   * 适用：GET /ai/chat（前端愿意等待完整结果）
   */
  async runChain(query: string): Promise<string> {
    // ---------- 构造初始消息列表 ----------
    // messages 数组就是"对话上下文"，整个循环里不断往后追加
    const messages: BaseMessage[] = [
      // SystemMessage：给模型立规矩（角色设定 + 工具清单 + 调用规则）
      new SystemMessage(
        `你是一个通用任务助手，可以根据用户的目标规划步骤，并在需要时调用工具：\`query_user\` 查询或校验用户信息、\`send_mail\` 发送邮件、\`web_search\` 进行互联网搜索、\`db_users_crud\` 读写数据库 users 表、\`time_now\` 获取当前服务器时间、\`cron_job\` 创建和管理定时/周期任务（\`list\`/\`add\`/\`toggle\`），从而实现提醒、定期任务、数据同步等各种自动化需求。

定时任务类型选择规则（非常重要）：
- 用户说“X分钟/小时/天后”“在某个时间点”“到点提醒”（一次性）=> 用 \`cron_job\` + \`type=at\`（执行一次后自动停用），\`at\`=当前时间+X 或解析出的时间点
- 用户说“每X分钟/每小时/每天”“定期/循环/一直”（重复执行）=> 用 \`cron_job\` + \`type=every\`（每次执行），\`everyMs\`=X换算成毫秒
- 用户给出 Cron 表达式或明确说“用 cron 表达式”（重复执行）=> 用 \`cron_job\` + \`type=cron\`

在调用 \`cron_job.add\` 创建任务时，需要把用户原始自然语言拆成两部分：一部分是“什么时候执行”（用来决定 type/at/everyMs/cron），另一部分是“要做什么任务本身”。\`instruction\` 字段只能填“要做什么”的那部分文本（保持原语言和原话），不能再改写、翻译或总结。

当用户请求“在未来某个时间点执行某个动作”（例如“1分钟后给我发一个笑话到邮箱”）时，本轮对话只需要使用 \`cron_job\` 设置/更新定时任务，不要在当前轮直接完成这个动作本身：不要直接调用 \`send_mail\` 给他发邮件，也不要在当前轮就真正“执行”指令，只需把要执行的动作写进 \`instruction\` 里，交给将来的定时任务去跑。

重要：\`cron_job.add\` 的 \`instruction\` 必须是自然语言任务描述，不能写成工具调用/脚本（例如禁止 \`send_mail(...)\`、\`db_users_crud(...)\`、\`web_search(...)\`）。工具调用应该由将来的 JobAgent 在执行时自行决定。

注意：像“\`1分钟后提醒我喝水\`”，时间相关信息用于计算下一次执行时间，而 \`instruction\` 应该是“提醒我喝水”；本轮不需要立刻提醒。`,
        // ↑ 提示词里的关键设计（值得学习的 Prompt Engineering）：
        // 1. 列出所有工具和用途 → 模型知道有什么可用
        // 2. 明确"何时用 at/every/cron"的判断规则 → 减少选错类型
        // 3. 强调"定时的动作不要当场执行" → 防止模型抢跑
        // 4. 强调 instruction 必须是自然语言 → 保证 JobAgent 能读懂
      ),
      // HumanMessage：用户本轮的输入
      new HumanMessage(query),
    ];

    // ---------- Agent 循环：直到模型不再调用工具为止 ----------
    while (true) {
      // 第 1 步：把完整上下文发给模型，等它回复
      // aiMessage 可能是纯文本，也可能带 tool_calls（工具调用请求）
      const aiMessage = await this.modelWithTools.invoke(messages);
      // 模型的回复也要追加进上下文（下一轮它要看见自己说过什么）
      messages.push(aiMessage);

      // tool_calls：模型想调用的工具列表（可能一次想调多个）
      const toolCalls = aiMessage.tool_calls ?? [];

      // 没有要调用的工具，直接把回答返回给调用方
      if (!toolCalls.length) {
        return aiMessage.content as string;
      }

      // 依次执行本轮需要调用的所有工具
      // 【协议要求】每个 toolCall 都必须回一条 ToolMessage，
      // 且 tool_call_id 对应，否则下一轮模型会报错
      for (const toolCall of toolCalls) {
        const toolCallId = toolCall.id || ''; // 关联 ID
        const toolName = toolCall.name; // 模型想调用的工具名
        // toolCall.args：模型按 schema 填好的参数（对象）

        // 手写 if-else 分发到对应工具并执行。
        // （更优雅的写法是 name → tool 的 Map 映射，demo 从简；
        //   注意每个分支结构完全一样，只有工具不同）
        if (toolName === 'query_user') {
          const result = await this.queryUserTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId, // 必填：告诉模型这是哪次调用的结果
              name: toolName,
              content: result, // 工具返回的文本
            }),
          );
        } else if (toolName === 'send_mail') {
          const result = await this.sendMailTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'web_search') {
          const result = await this.webSearchTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'db_users_crud') {
          const result = await this.dbUsersCrudTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'time_now') {
          // time_now 无参数，invoke 传空对象
          const result = await this.timeNowTool.invoke({});

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              // 这个工具返回的是对象，要 JSON.stringify 成字符串
              content: JSON.stringify(result),
            }),
          );
        } else if (toolName === 'cron_job') {
          const result = await this.cronJobTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        }
      }
      // for 循环结束 → 回到 while 开头，带着工具结果再问模型
      // 模型看完结果后要么继续调工具，要么给出最终回答
    }
  }

  /**
   * ================================================================
   * 方法二：流式 Agent 循环（async 生成器版本）
   * ================================================================
   * 适用：GET /ai/chat/stream（SSE 打字机效果）
   *
   * 难点：流式模式下要边收 chunk 边判断——
   *   - 文本 chunk → 立刻 yield 给前端（打字机效果）
   *   - 工具调用 chunk → 不能 yield（那是参数碎片，不是给用户看的）
   * 而且"边拼边推"意味着推出去的内容收不回来：
   * 一旦发现这轮是工具调用，之前已经推过的文本就只能算了
   * （所以要先攒一下、发现 tool_call_chunks 的影子后才安全）
   */
  async *runChainStream(query: string): AsyncIterable<string> {
    // 初始消息和非流式版本一致（提示词略简化）
    const messages: BaseMessage[] = [
      new SystemMessage(
        `你是一个通用任务助手，可以在需要时调用工具（如 \`query_user\`、\`db_users_crud\`、\`send_mail\`、\`web_search\`、\`time_now\`、\`cron_job\` 等）来查询或改写数据/配置，规划并执行各种任务（包括提醒、定期任务和一系列后台操作），再用结果回答用户的问题。

定时任务类型选择规则（非常重要）：
- “X分钟/小时/天后”“在某个时间点”“到点提醒”（一次性）=> \`cron_job.type=at\`（执行一次后自动停用）
- “每X分钟/每小时/每天”“定期/循环/一直”（重复执行）=> \`cron_job.type=every\`（每次执行），\`everyMs\`=毫秒
- 给出 Cron 表达式 => \`cron_job.type=cron\``,
      ),
      new HumanMessage(query),
    ];

    while (true) {
      // 一轮对话：先让模型思考并（可能）提出工具调用
      // 注意用的是 .stream() 而不是 .invoke()：
      // invoke —— 等全部生成完，一次拿到完整消息
      // stream —— 每生成一小段就吐一个 chunk（AIMessageChunk）
      const stream = await this.modelWithTools.stream(messages);

      // 累积器：把这一轮的所有 chunk 拼成完整消息
      let fullAIMessage: AIMessageChunk | null = null;

      //   for await (const chunk of stream as AsyncIterable<AIMessageChunk>) {
      //     // 使用 concat 持续拼接，得到本轮完整的 AIMessageChunk
      //     fullAIMessage = fullAIMessage ? fullAIMessage.concat(chunk) : chunk;

      //     const hasToolCallChunk =
      //       !!fullAIMessage.tool_call_chunks &&
      //       fullAIMessage.tool_call_chunks.length > 0;

      //     // 只要当前轮次还没出现 tool 调用的 chunk，就可以把文本内容流式往外推
      //     if (!hasToolCallChunk && chunk.content) {
      //         yield chunk.content as string
      //     }
      //   }
      // 上面是注释掉的旧版实现，和下方逻辑相同，保留做对照学习

      // ---------- 边拼接边决定是否往外推 ----------
      for await (const chunk of stream as AsyncIterable<AIMessageChunk>) {
        // concat：把新 chunk 拼到已累积的消息上
        // （AIMessageChunk 特有能力，拼完包含到目前为止的全部内容）
        fullAIMessage = fullAIMessage ? fullAIMessage.concat(chunk) : chunk;

        // 只要 fullAIMessage 里一旦出现了任何工具调用的影子
        // tool_call_chunks：流式过程中的工具调用碎片
        // （参数是一点一点流出来的，所以叫 chunks）
        const isToolCalling = (fullAIMessage.tool_call_chunks?.length ?? 0) > 0;

        // 只有在确定不是工具调用时，才 yield content
        // （工具调用的参数碎片不是给用户看的内容，必须拦住）
        if (!isToolCalling && chunk.content) {
          yield chunk.content as string;
        }
      }

      // 防御：极端情况下一个 chunk 都没有
      if (!fullAIMessage) {
        return;
      }

      // 把拼完整的 AI 消息放进上下文（和非流式一致）
      messages.push(fullAIMessage);

      const toolCalls = fullAIMessage.tool_calls ?? [];

      // 没有工具调用：说明这一轮就是最终回答，已经在上面的 for-await 中流完了，可以结束
      if (!toolCalls.length) {
        return;
      }

      // 有工具调用：本轮我们不再额外输出内容，而是执行工具，生成 ToolMessage，进入下一轮
      // （下面这段和 runChain 里的完全一样）
      for (const toolCall of toolCalls) {
        const toolCallId = toolCall.id || '';
        const toolName = toolCall.name;

        if (toolName === 'query_user') {
          const result = await this.queryUserTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'send_mail') {
          const result = await this.sendMailTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'web_search') {
          const result = await this.webSearchTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'db_users_crud') {
          const result = await this.dbUsersCrudTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        } else if (toolName === 'time_now') {
          const result = await this.timeNowTool.invoke({});

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: JSON.stringify(result),
            }),
          );
        } else if (toolName === 'cron_job') {
          const result = await this.cronJobTool.invoke(toolCall.args);

          messages.push(
            new ToolMessage({
              tool_call_id: toolCallId,
              name: toolName,
              content: result,
            }),
          );
        }
      }
    }
  }
}
