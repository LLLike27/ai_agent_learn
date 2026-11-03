import 'dotenv/config';
import { ChatOpenAI } from '@langchain/openai';
import {
    ChatPromptTemplate,
    SystemMessagePromptTemplate,
    HumanMessagePromptTemplate,
} from '@langchain/core/prompts';

const model = new ChatOpenAI({
    modelName: process.env.OPENAI_MODEL_NAME,
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0,
    configuration: {
        baseURL: process.env.OPENAI_BASE_URL,
    },
});

const systemTemplate = SystemMessagePromptTemplate.fromTemplate(
    `你是一名资深工程团队负责人，擅长用结构化、易读的方式写技术周报。
写作风格要求：{tone}。
请根据后续用户提供的信息，帮他生成一份适合给老板和团队同时抄送的周报草稿。`
);

const humanTemplate = HumanMessagePromptTemplate.fromTemplate(
    `本周信息如下：
    公司名称：{company_name}
    团队名称：{team_name}
    直接汇报对象：{manager_name}
    本周时间范围：{week_range}
    本周团队核心目标：
    {team_goal}`
)

const composedTemplate = ChatPromptTemplate.fromMessages([
    systemTemplate,
    humanTemplate,
]);

const chatMessages = await composedTemplate.formatMessages({
    tone: '专业、清晰、略带鼓励',
    company_name: '星航科技',
    team_name: '智能应用平台组',
    manager_name: '王总',
    week_range: '2025-05-05 ~ 2025-05-11',
    team_goal: '完成内部 AI 助手灰度上线，并确保核心链路稳定。',
});

const steam = await model.stream(chatMessages);
for await (const chunk of steam) {
    process.stdout.write(chunk.content);
}