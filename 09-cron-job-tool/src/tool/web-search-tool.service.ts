/**
 * ============================================================
 * 联网搜索工具（web-search-tool.service.ts）
 * ============================================================
 *
 * 【这个文件是干嘛的？】
 * 定义 LangChain 工具 web_search：让 AI 能联网搜索。
 * 底层调用博查（Bocha）的 Web Search API，
 * API Key 从 .env 的 BOCHA_API_KEY 读取。
 *
 * 【为什么需要联网搜索？】
 * 大模型的知识停留在训练截止日期，且不知道实时信息。
 * 用户问"最近的新闻"时，Agent 应调用本工具拿到最新网页结果。
 *
 * 【学习要点】
 * 1. 工具内部可以调用任意外部 HTTP API（fetch）
 * 2. "把结果格式化成模型易读的文本"是一门手艺：
 *    这里把 JSON 响应整理成「标题/URL/摘要」的清单文本返回
 * 3. 错误处理的黄金法则【工具内部永远不要 throw】：
 *    工具抛异常会中断整个 Agent 循环；
 *    把错误信息作为字符串返回，模型反而能读懂并向用户解释
 */

import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';

@Injectable()
export class WebSearchToolService {
  readonly tool;

  @Inject(ConfigService)
  private readonly configService: ConfigService;

  constructor() {
    // ---------- 参数 schema ----------
    const webSearchArgsSchema = z.object({
      query: z
        .string()
        .min(1) // 至少 1 个字符，防止空搜索
        .describe('搜索关键词，例如：公司年报、某个事件等'),
      count: z
        .number()
        .int() // 整数
        .min(1)
        .max(20) // 限制 1~20 条，防止模型传离谱的数
        .optional()
        .describe('返回的搜索结果数量，默认 10 条'),
    });

    this.tool = tool(
      async ({ query, count }: { query: string; count?: number }) => {
        // ---------- 前置检查：配置缺失时友好返回（而非崩溃） ----------
        const apiKey = this.configService.get<string>('BOCHA_API_KEY');
        if (!apiKey) {
          return 'Bocha Web Search 的 API Key 未配置（环境变量 BOCHA_API_KEY），请先在服务端配置后再重试。';
        }

        // 博查 Web Search API 地址
        const url = 'https://api.bochaai.com/v1/web-search';
        // 请求体：freshness 不限时间 / summary 只要摘要 / count 条数
        const body = {
          query,
          freshness: 'noLimit',
          summary: true,
          count: count ?? 10,
        };

        // 原生 fetch 发 POST 请求（Node 18+ 内置，无需 axios）
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`, // Bearer Token 认证
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });

        // ---------- HTTP 层错误：返回描述字符串，不 throw ----------
        if (!response.ok) {
          const errorText = await response.text();
          return `搜索 API 请求失败，状态码: ${response.status}, 错误信息: ${errorText}`;
        }

        // ---------- 解析响应 JSON（两段 try 防御式编程） ----------
        let json: any;
        try {
          json = await response.json();
        } catch (e) {
          return `搜索 API 请求失败，原因是：搜索结果解析失败 ${(e as Error).message}`;
        }

        try {
          // 博查业务码：code=200 才算成功，data 里是真正数据
          if (json.code !== 200 || !json.data) {
            return `搜索 API 请求失败，原因是: ${json.msg ?? '未知错误'}`;
          }

          // 网页结果列表（可能为空）
          const webpages = json.data.webPages?.value ?? [];
          if (!webpages.length) {
            return '未找到相关结果。';
          }

          // ---------- 关键：把 JSON 整理成模型易读的纯文本 ----------
          // 模型读结构化文本比读原始 JSON 更准确、更省 token。
          // 每条结果包含：序号、标题、URL、摘要、站点信息、时间
          const formatted = webpages
            .map(
              (page: any, idx: number) =>
                `引用: ${idx + 1}
标题: ${page.name}
URL: ${page.url}
摘要: ${page.summary}
网站名称: ${page.siteName}
网站图标: ${page.siteIcon}
发布时间: ${page.dateLastCrawled}`,
            )
            .join('\n\n');

          return formatted;
        } catch (e) {
          return `搜索 API 请求失败，原因是：搜索结果解析失败 ${(e as Error).message}`;
        }
      },
      {
        name: 'web_search',
        description:
          '使用 Bocha Web Search API 搜索互联网网页。输入为搜索关键词（可选 count 指定结果数量），返回包含标题、URL、摘要、网站名称、图标和时间等信息的结果列表。',
        schema: webSearchArgsSchema,
      },
    );
  }
}
