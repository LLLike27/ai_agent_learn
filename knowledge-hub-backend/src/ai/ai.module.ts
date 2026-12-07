import { Module } from '@nestjs/common';
import { PipelineModule } from '../pipeline/pipeline.module.js';
import { AiChatService } from './ai-chat.service.js';
import { AiStreamService } from './ai-stream.service.js';
import { AiController } from './ai.controller.js';
import { ChatSessionService } from './chat-session.service.js';
import { HybridRetrievalService } from './hybrid-retrieval.service.js';
import { RerankerService } from './reranker.service.js';
import { WebSearchService } from './web-search.service.js';

@Module({
  imports: [PipelineModule],
  controllers: [AiController],
  providers: [
    AiChatService,
    AiStreamService,
    ChatSessionService,
    HybridRetrievalService,
    RerankerService,
    WebSearchService,
  ],
})
export class AiModule {}
