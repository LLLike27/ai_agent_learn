import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentService } from './document.service.js';
import { DocumentReviewService } from './document-review.service.js';
import { DocumentController } from './document.controller.js';
import { FileParserService } from './parser/file-parser.service.js';
import { DocumentEntity } from './entities/document.entity.js';
import {
  DocumentContent,
  DocumentContentSchema,
} from './schemas/document-content.schema.js';

@Module({
  imports: [
    // 注册 Postgres 实体元数据（配合根模块 forRoot 的 autoLoadEntities）
    TypeOrmModule.forFeature([DocumentEntity]),
    // 注册 Mongo 模型：@InjectModel(DocumentContent.name) 的
    // "DocumentContentModel" token 由 forFeature 提供，仅 forRoot 不够
    MongooseModule.forFeature([
      { name: DocumentContent.name, schema: DocumentContentSchema },
    ]),
  ],
  controllers: [DocumentController],
  providers: [DocumentService, DocumentReviewService, FileParserService],
  exports: [DocumentService, DocumentReviewService, FileParserService],
})
export class DocumentModule {}
